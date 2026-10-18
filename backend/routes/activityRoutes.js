const express = require("express");
const jwt = require("jsonwebtoken");
const Activity = require("../models/Activity");
const User = require("../models/User");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");
const { storeAgentActivity } = require("../services/activityService");

const router = express.Router();

// Receive activity from monitoring agent
router.post("/", async (req, res) => {
  try {
    const authorization = req.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token || !process.env.JWT_SECRET) {
      return res.status(401).json({ success: false, message: "Agent sign-in is required" });
    }
    let agentUser;
    try {
      agentUser = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    } catch {
      return res.status(401).json({ success: false, message: "Agent sign-in expired; sign in again" });
    }
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const {
      userId: requestedUserId,
      deviceId,
      activityType,
      action,
      details,
      timestamp,
      eventId,
    } = body;

    const allowedTypes = ["login", "logout", "process", "file", "usb", "system"];
    if (typeof deviceId !== "string" || !deviceId.trim() || deviceId.length > 160
      || !allowedTypes.includes(activityType) || typeof action !== "string" || !action.trim() || action.length > 100
      || (eventId !== undefined && (typeof eventId !== "string" || !eventId.trim() || eventId.length > 100))
      || (body.deviceName !== undefined && (typeof body.deviceName !== "string" || body.deviceName.length > 160))
      || (body.operatingSystem !== undefined && (typeof body.operatingSystem !== "string" || body.operatingSystem.length > 80))
      || (details !== undefined && (!details || typeof details !== "object" || Array.isArray(details) || Buffer.byteLength(JSON.stringify(details)) > 16000))) {
      return res.status(400).json({
        success: false,
        message: "Activity data is missing or invalid",
      });
    }
    const parsedTimestamp = timestamp === undefined ? new Date() : new Date(timestamp);
    if (Number.isNaN(parsedTimestamp.getTime()) || parsedTimestamp.getTime() > Date.now() + 5 * 60 * 1000) {
      return res.status(400).json({ success: false, message: "Activity timestamp is invalid or in the future" });
    }

    const userId = agentUser.id;
    const user = await User.findById(userId).select("status role").lean();
    if (!user) return res.status(401).json({ success: false, message: "Agent account no longer exists" });
    if (user.role !== "employee") return res.status(403).json({ success: false, message: "Monitoring agents require an employee account" });
    if (user.status === "suspended") return res.status(403).json({ success: false, code: "ACCOUNT_SUSPENDED", message: "This employee account is suspended; activity upload is disabled." });
    if (requestedUserId && String(requestedUserId) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Agent account does not match activity user" });
    }
    const { activity, duplicate } = await storeAgentActivity({
      userId, deviceId: deviceId.trim(), deviceName: body.deviceName, operatingSystem: body.operatingSystem,
      activityType, action: action.trim(), details: details || {}, timestamp: parsedTimestamp, eventId, ipAddress: req.ip,
    });

    res.status(duplicate ? 200 : 201).json({
      success: true,
      duplicate,
      message: duplicate ? "Duplicate activity ignored" : "Activity stored successfully",
      activity,
    });
  } catch (error) {
    console.error("Activity error:", error);

    res.status(error.statusCode || 500).json({
      success: false,
      message: "Failed to store activity",
    });
  }
});

// Get recent activities
router.get("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 100);
    const activities = await Activity.find().sort({ timestamp: -1 }).limit(limit);

    res.json({
      success: true,
      count: activities.length,
      activities,
    });
  } catch (error) {
    console.error("Activity fetch error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch activities",
    });
  }
});

module.exports = router;
