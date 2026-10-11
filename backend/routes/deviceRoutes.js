const express = require("express");
const jwt = require("jsonwebtoken");
const Device = require("../models/Device");
const User = require("../models/User");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/heartbeat", async (req, res) => {
  const authorization = req.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || !process.env.JWT_SECRET) return res.status(401).json({ success: false, message: "Agent sign-in is required" });
  try {
    const agentUser = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(agentUser.id).select("name");
    if (!user) return res.status(401).json({ success: false, message: "Agent account no longer exists" });
    const { deviceId, deviceName, operatingSystem } = req.body;
    if (!deviceId) return res.status(400).json({ success: false, message: "Device ID is required" });
    await Device.findOneAndUpdate({ deviceId }, { $set: {
      deviceId, name: deviceName || deviceId, username: user.name, userId: user._id,
      operatingSystem: operatingSystem || "Windows", ipAddress: req.ip,
      lastSeen: new Date(), status: "online",
    } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
    return res.json({ success: true });
  } catch (error) {
    return res.status(401).json({ success: false, message: error.name === "JsonWebTokenError" || error.name === "TokenExpiredError" ? "Agent sign-in expired; sign in again" : "Device check-in failed" });
  }
});

router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const devices = await Device.find().populate("userId", "name email").sort({ lastSeen: -1 });
    const now = Date.now();
    res.json({ success: true, devices: devices.map((device) => ({
      ...device.toObject(),
      status: now - new Date(device.lastSeen).getTime() < 2 * 60 * 1000 ? "online" : "offline",
    })) });
  } catch (error) {
    console.error("Device fetch error:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch devices" });
  }
});

module.exports = router;
