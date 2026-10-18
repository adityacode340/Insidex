const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        deviceId: {
            type: String,
            required: true
        },

        username: {
            type: String,
            required: true
        },

        activityType: {
            type: String,
            enum: [
                "login",
                "logout",
                "process",
                "file",
                "usb",
                "system"
            ],
            required: true
        },

        action: {
            type: String,
            required: true
        },

        details: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        eventId: {
            type: String,
            sparse: true
        },

        timestamp: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

// Agent retries reuse their event ID; index that lookup so idempotent delivery
// remains fast as activity history grows.
activitySchema.index({ eventId: 1, deviceId: 1 }, { sparse: true });

module.exports = mongoose.model("Activity", activitySchema);
