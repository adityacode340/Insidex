const express = require("express");
const User = require("../models/User");
const Activity = require("../models/Activity");
const Device = require("../models/Device");
const Alert = require("../models/Alert");
const { requireAuth } = require("../middleware/authMiddleware");
const { calculateUserRisk } = require("../services/riskService");

const router = express.Router();
const DAY_MS = 24 * 60 * 60 * 1000;

function requireEmployee(req, res, next) {
  if (req.auth?.role !== "employee") {
    return res.status(403).json({ success: false, message: "Employee access is required" });
  }
  return next();
}

function reviewReasons(activity) {
  const reasons = [];
  if (activity.activityType === "usb" && activity.action === "device_connected") reasons.push("Removable device connected");
  if (activity.action === "file_deleted") reasons.push("File deletion detected");
  const processName = activity.details?.process_name?.toLowerCase() || "";
  if (["powershell", "cmd.exe", "wscript", "cscript"].some((name) => processName.includes(name))) {
    reasons.push("Administrative command process started");
  }
  const hour = new Date(activity.timestamp).getHours();
  if (activity.activityType === "login" && activity.action !== "user_login" && (hour < 6 || hour >= 22)) reasons.push("Login outside usual hours");
  return reasons;
}

// This endpoint derives its account scope only from the verified login token.
// Clients cannot request another employee's dashboard by supplying an ID.
router.get("/dashboard", requireAuth, requireEmployee, async (req, res) => {
  try {
    const userId = req.auth.id;
    const now = new Date();
    const todayStart = new Date(now.getTime() - DAY_MS);
    const weekStart = new Date(now.getTime() - 7 * DAY_MS);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const [user, devices, activityCount, todayCount, weekCount, activities, risk, activeAlerts, recentAlerts] = await Promise.all([
      User.findById(userId).select("name email role createdAt").lean(),
      Device.find({ userId }).select("deviceId name operatingSystem lastSeen").sort({ lastSeen: -1 }).lean(),
      Activity.countDocuments({ userId }),
      Activity.countDocuments({ userId, timestamp: { $gte: todayStart } }),
      Activity.countDocuments({ userId, timestamp: { $gte: weekStart } }),
      Activity.find({ userId }).select("deviceId activityType action details timestamp").sort({ timestamp: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      calculateUserRisk(userId),
      Alert.countDocuments({ userId, status: "active" }),
      Alert.find({ userId }).select("riskScore riskLevel reasons status createdAt").sort({ createdAt: -1 }).limit(10).lean(),
    ]);
    if (!user) return res.status(404).json({ success: false, message: "Account not found" });

    const onlineDevices = devices.filter((device) => device.lastSeen && now.getTime() - new Date(device.lastSeen).getTime() < 2 * 60 * 1000).length;
    const totalPages = Math.ceil(activityCount / limit);
    return res.json({
      success: true,
      user,
      stats: {
        totalActivities: activityCount,
        last24Hours: todayCount,
        last7Days: weekCount,
        deviceCount: devices.length,
        onlineDevices,
        activeAlerts,
        riskScore: risk.riskScore,
        riskLevel: risk.riskLevel,
        riskReasons: risk.reasons,
        riskPeriodDays: risk.periodDays,
      },
      devices: devices.map((device) => ({ ...device, status: device.lastSeen && now.getTime() - new Date(device.lastSeen).getTime() < 2 * 60 * 1000 ? "online" : "offline" })),
      activities: activities.map((activity) => ({ ...activity, reviewReasons: reviewReasons(activity) })),
      alerts: recentAlerts,
      pagination: { page, limit, total: activityCount, totalPages, hasMore: page < totalPages },
      calculatedAt: now,
    });
  } catch (error) {
    console.error("Employee dashboard fetch error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to load employee dashboard" });
  }
});

module.exports = router;
