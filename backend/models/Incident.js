const mongoose = require("mongoose");

const incidentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: "", trim: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  alertId: { type: mongoose.Schema.Types.ObjectId, ref: "Alert", default: null },
  severity: { type: String, enum: ["Low", "Medium", "High", "Critical"], default: "Medium" },
  status: { type: String, enum: ["open", "investigating", "resolved"], default: "open" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

module.exports = mongoose.model("Incident", incidentSchema);
