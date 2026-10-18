const mongoose = require("mongoose");

const timelineEntrySchema = new mongoose.Schema({
  type: { type: String, enum: ["created", "status", "note", "access"], required: true },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

const incidentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: "", trim: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  alertId: { type: mongoose.Schema.Types.ObjectId, ref: "Alert", default: null },
  severity: { type: String, enum: ["Low", "Medium", "High", "Critical"], default: "Medium" },
  status: { type: String, enum: ["open", "investigating", "resolved"], default: "open" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  timeline: { type: [timelineEntrySchema], default: [] },
}, { timestamps: true });

module.exports = mongoose.model("Incident", incidentSchema);
