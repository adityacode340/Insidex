const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        riskScore: {
            type: Number,
            required: true,
            min: 0,
            max: 100
        },

        riskLevel: {
            type: String,
            enum: ["Low", "Medium", "High", "Critical"],
            required: true
        },

        reasons: {
            type: [String],
            default: []
        },

        status: {
            type: String,
            enum: ["active", "reviewed", "resolved"],
            default: "active"
        },

        createdAt: {
            type: Date,
            default: Date.now
        }
    }
);

module.exports = mongoose.model("Alert", alertSchema);