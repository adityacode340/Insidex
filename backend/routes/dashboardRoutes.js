const express = require("express");
const Activity = require("../models/Activity");
const Alert = require("../models/Alert");
const Device = require("../models/Device");
const Incident = require("../models/Incident");
const User = require("../models/User");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");
const { calculateUserRisk } = require("../services/riskService");

const router = express.Router();

router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const start = new Date(todayStart);
    start.setUTCDate(start.getUTCDate() - 6);
    const [users, devices, activeAlerts, openIncidents, activityCount, todayActivities, recentActivities, alerts, activityByDay] = await Promise.all([
      User.find({ role: "employee" }).select("name email role").lean(),
      Device.find().lean(),
      Alert.countDocuments({ status: "active" }),
      Incident.countDocuments({ status: { $ne: "resolved" } }),
      Activity.countDocuments(),
      Activity.countDocuments({ timestamp: { $gte: todayStart } }),
      Activity.find().sort({ timestamp: -1 }).limit(8).lean(),
      Alert.find().populate("userId", "name email").sort({ createdAt: -1 }).limit(5).lean(),
      Activity.aggregate([
        { $match: { timestamp: { $gte: start } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp" } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    const risks = await Promise.all(users.map((user) => calculateUserRisk(user._id)));
    const riskByUser = new Map(risks.map((risk) => [risk.userId, risk]));
    const scoredRisks = risks.filter((risk) => risk.activityCount > 0);
    const riskDistribution = { Low: 0, Medium: 0, High: 0, Critical: 0 };
    for (const risk of scoredRisks) riskDistribution[risk.riskLevel] += 1;
    const dailyCounts = new Map(activityByDay.map((item) => [item._id, item.count]));
    const activityTrend = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(start);
      day.setUTCDate(start.getUTCDate() + index);
      const key = day.toISOString().slice(0, 10);
      return { date: key, label: day.toLocaleDateString("en", { weekday: "short", timeZone: "UTC" }), count: dailyCounts.get(key) || 0 };
    });
    const highRiskUsers = users.map((user) => ({ ...user, ...riskByUser.get(String(user._id)) }))
      .filter((user) => ["High", "Critical"].includes(user.riskLevel))
      .sort((a, b) => b.riskScore - a.riskScore).slice(0, 5);
    res.json({ success: true, summary: {
      totalUsers: users.length,
      totalDevices: devices.length,
      activeDevices: devices.filter((device) => device.lastSeen && Date.now() - new Date(device.lastSeen).getTime() < 120000).length,
      activityCount, todayActivities, activeAlerts, openIncidents,
      riskDistribution,
      averageRisk: scoredRisks.length ? Math.round(scoredRisks.reduce((sum, risk) => sum + risk.riskScore, 0) / scoredRisks.length) : null,
      activityTrend, highRiskUsers, recentActivities, recentAlerts: alerts,
    } });
  } catch (error) {
    console.error("Dashboard summary error:", error.message);
    res.status(500).json({ success: false, message: "Failed to load dashboard data" });
  }
});

module.exports = router;
