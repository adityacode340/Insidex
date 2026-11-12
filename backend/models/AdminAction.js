const mongoose = require("mongoose");

const adminActionSchema = new mongoose.Schema({
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, enum: ["suspended", "restored", "risk_reset"], required: true },
    reason: { type: String, trim: true, default: "" },
    alertId: { type: mongoose.Schema.Types.ObjectId, ref: "Alert", default: null },
    incidentId: { type: mongoose.Schema.Types.ObjectId, ref: "Incident", default: null },
}, { timestamps: true });

adminActionSchema.index({ targetUserId: 1, createdAt: -1 });

module.exports = mongoose.model("AdminAction", adminActionSchema);
