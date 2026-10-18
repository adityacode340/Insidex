const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        password: {
            type: String,
            required: true
        },

        role: {
            type: String,
            enum: ["admin", "employee"],
            default: "employee"
        },

        status: {
            type: String,
            enum: ["active", "suspended"],
            default: "active"
        },

        suspendedAt: { type: Date, default: null },
        suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        suspensionReason: { type: String, trim: true, default: "" }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("User", userSchema);
