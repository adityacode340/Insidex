const mongoose = require("mongoose");

const deviceSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  username: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  operatingSystem: { type: String, default: "Windows" },
  ipAddress: { type: String, default: "" },
  lastSeen: { type: Date, default: Date.now },
  status: { type: String, enum: ["online", "offline"], default: "online" },
}, { timestamps: true });

module.exports = mongoose.model("Device", deviceSchema);
