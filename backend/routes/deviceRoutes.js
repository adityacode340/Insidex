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
    const agentUser = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    req.agentUserId = agentUser.id;
  } catch {
    return res.status(401).json({ success: false, message: "Agent sign-in expired; sign in again" });
  }
  try {
    const user = await User.findById(req.agentUserId).select("name role status");
    if (!user) return res.status(401).json({ success: false, message: "Agent account no longer exists" });
    if (user.role !== "employee") return res.status(403).json({ success: false, message: "Monitoring agents require an employee account" });
    if (user.status === "suspended") return res.status(403).json({ success: false, code: "ACCOUNT_SUSPENDED", message: "This employee account is suspended; device check-in is disabled." });
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const { deviceId, deviceName, operatingSystem } = body;
    if (typeof deviceId !== "string" || !deviceId.trim() || deviceId.length > 160
      || (deviceName !== undefined && (typeof deviceName !== "string" || deviceName.length > 160))
      || (operatingSystem !== undefined && (typeof operatingSystem !== "string" || operatingSystem.length > 80))) {
      return res.status(400).json({ success: false, message: "Device identity data is missing or invalid" });
    }
    try {
      await Device.findOneAndUpdate({ deviceId: deviceId.trim(), userId: user._id }, { $set: {
        deviceId: deviceId.trim(), name: (deviceName || deviceId).trim(), username: user.name, userId: user._id,
        operatingSystem: operatingSystem || "Windows", ipAddress: req.ip,
        lastSeen: new Date(), status: "online",
      } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ success: false, message: "This device is already enrolled to a different employee account" });
      throw error;
    }
    return res.json({ success: true });
  } catch (error) {
    console.error("Device check-in error:", error.message);
    return res.status(500).json({ success: false, message: "Device check-in failed" });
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

router.delete("/:deviceId", requireAuth, requireAdmin, async (req, res) => {
  try {
    const device = await Device.findOne({ deviceId: req.params.deviceId });
    if (!device) return res.status(404).json({ success: false, message: "Device not found" });
    if (device.lastSeen && Date.now() - new Date(device.lastSeen).getTime() < 2 * 60 * 1000) {
      return res.status(409).json({ success: false, message: "Stop the monitoring agent and wait until this device is offline before removing it" });
    }
    await device.deleteOne();
    return res.json({ success: true, message: "Offline device removed. Existing activity history was kept." });
  } catch (error) {
    console.error("Device remove error:", error.message);
    return res.status(500).json({ success: false, message: "Failed to remove device" });
  }
});

module.exports = router;
