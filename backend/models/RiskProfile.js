const mongoose = require("mongoose");

const riskProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  riskScore: { type: Number, min: 0, max: 100, required: true },
  riskLevel: { type: String, enum: ["Low", "Medium", "High", "Critical"], required: true },
  reasons: { type: [String], default: [] },
  activityCount: { type: Number, default: 0 },
  periodDays: { type: Number, default: 7 },
  calculatedAt: { type: Date, default: Date.now },
  riskResetAt: { type: Date, default: null },
  alertSuppressedAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model("RiskProfile", riskProfileSchema);
