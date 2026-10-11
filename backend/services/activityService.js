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
    const existing = await Activity.findOne({ eventId, deviceId });
    if (existing) return { activity: existing, duplicate: true };
  }
  const activity = await Activity.create({ userId, deviceId, username: user.name, activityType, action, details, timestamp: timestamp || new Date(), eventId });
  await Device.findOneAndUpdate({ deviceId }, { $set: {
    deviceId, name: deviceName || deviceId, username: user.name, userId,
    operatingSystem: operatingSystem || "Windows", ipAddress: ipAddress || "",
    lastSeen: new Date(), status: "online",
  } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
  try { await evaluateAndAlert(userId); }
  catch (error) { console.error("Risk evaluation after activity failed:", error.message); }
  return { activity, duplicate: false };
}

module.exports = { storeAgentActivity };
