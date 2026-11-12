const Activity = require("../models/Activity");
const Device = require("../models/Device");
const User = require("../models/User");
const { evaluateAndAlert } = require("./riskService");

async function storeAgentActivity({ userId, deviceId, deviceName, operatingSystem, activityType, action, details, timestamp, eventId, ipAddress }) {
  const user = await User.findById(userId).select("name");
  if (!user) {
    const error = new Error("Agent account no longer exists");
    error.statusCode = 401;
    throw error;
  }
  if (eventId) {
    const existing = await Activity.findOne({ eventId, deviceId, userId });
    if (existing) return { activity: existing, duplicate: true };
  }
  try {
    await Device.findOneAndUpdate({ deviceId, userId }, { $set: {
      deviceId, name: deviceName || deviceId, username: user.name, userId,
      operatingSystem: operatingSystem || "Windows", ipAddress: ipAddress || "",
      lastSeen: new Date(), status: "online",
    } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
  } catch (error) {
    if (error.code === 11000) {
      const conflict = new Error("This device is already enrolled to a different employee account");
      conflict.statusCode = 409;
      throw conflict;
    }
    throw error;
  }
  const activity = await Activity.create({ userId, deviceId, username: user.name, activityType, action, details, timestamp: timestamp || new Date(), eventId });
  try { await evaluateAndAlert(userId, { forceAlert: activityType === "usb" && action === "device_connected" }); }
  catch (error) { console.error("Risk evaluation after activity failed:", error.message); }
  return { activity, duplicate: false };
}

module.exports = { storeAgentActivity };
