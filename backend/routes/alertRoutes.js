const express = require("express");
const Alert = require("../models/Alert");
const Incident = require("../models/Incident");
const RiskProfile = require("../models/RiskProfile");
const { calculateUserRisk } = require("../services/riskService");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();


// Get all alerts
router.get("/", requireAuth, requireAdmin, async (req, res) => {

    try {

        const alerts = await Alert.find()
            .populate("userId", "name email status suspendedAt suspensionReason")
            .sort({ createdAt: -1 })
            .limit(100);

        res.json({
            success: true,
            count: alerts.length,
            alerts
        });

    } catch (error) {

        console.error(
            "Alert fetch error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch alerts"
        });
    }
});


// Get alerts for one user
router.get("/user/:userId", requireAuth, requireAdmin, async (req, res) => {

    try {

        const alerts = await Alert.find({
            userId: req.params.userId
        })
        .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: alerts.length,
            alerts
        });

    } catch (error) {

        console.error(
            "User alert fetch error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch user alerts"
        });
    }
});

// ==========================================
// UPDATE ALERT STATUS
// ==========================================

router.put("/:alertId/status", requireAuth, requireAdmin, async (req, res) => {

    try {

        const { status } = req.body;

        const allowedStatuses = [
            "active",
            "reviewed",
            "resolved"
        ];

        if (!allowedStatuses.includes(status)) {

            return res.status(400).json({
                success: false,
                message: "Invalid alert status"
            });
        }

        const alert = await Alert.findByIdAndUpdate(
            req.params.alertId,
            {
                status: status
            },
            {
                returnDocument: "after"
            }
        ).populate("userId", "name email status suspendedAt suspensionReason");

        if (!alert) {

            return res.status(404).json({
                success: false,
                message: "Alert not found"
            });
        }

        res.json({
            success: true,
            message: "Alert status updated",
            alert
        });

    } catch (error) {

        console.error(
            "Alert update error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to update alert"
        });
    }
});

// Permanently remove a false-positive or duplicate alert while retaining the
// risk profile's dismissal point so the same existing events do not recreate it.
router.delete("/:alertId", requireAuth, requireAdmin, async (req, res) => {
    try {
        const alert = await Alert.findById(req.params.alertId);
        if (!alert) return res.status(404).json({ success: false, message: "Alert not found" });

        const risk = await calculateUserRisk(alert.userId);
        await RiskProfile.findOneAndUpdate(
            { userId: alert.userId },
            { $set: {
                riskScore: risk.riskScore,
                riskLevel: risk.riskLevel,
                reasons: risk.reasons,
                activityCount: risk.activityCount,
                periodDays: risk.periodDays,
                calculatedAt: risk.calculatedAt,
                alertSuppressedAt: risk.lastActivityAt || new Date(),
            } },
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        );
        await Incident.updateMany({ alertId: alert._id }, { $set: { alertId: null } });
        await alert.deleteOne();
        return res.json({ success: true, message: "Alert deleted. New activity can generate a fresh alert if the risk remains elevated." });
    } catch (error) {
        console.error("Alert delete error:", error.message);
        return res.status(500).json({ success: false, message: "Failed to delete alert" });
    }
});

module.exports = router;
