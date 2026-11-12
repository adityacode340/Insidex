const express = require("express");
const Alert = require("../models/Alert");
const Incident = require("../models/Incident");
const mongoose = require("mongoose");
const RiskProfile = require("../models/RiskProfile");
const AdminAction = require("../models/AdminAction");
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

        const linkedIncidents = await Incident.find({ alertId: { $in: alerts.map((alert) => alert._id) } })
            .select("alertId title status severity")
            .lean();
        const incidentsByAlertId = new Map(linkedIncidents.map((incident) => [String(incident.alertId), incident]));
        const alertsWithIncidents = alerts.map((alert) => ({ ...alert.toObject(), incident: incidentsByAlertId.get(String(alert._id)) || null }));

        res.json({
            success: true,
            count: alertsWithIncidents.length,
            alerts: alertsWithIncidents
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

        if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user reference" });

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

        if (!mongoose.isValidObjectId(req.params.alertId)) return res.status(400).json({ success: false, message: "Invalid alert reference" });

        const { status, resetRiskScore = false } = req.body || {};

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

        if (typeof resetRiskScore !== "boolean") {
            return res.status(400).json({ success: false, message: "resetRiskScore must be true or false" });
        }
        if (resetRiskScore && status !== "resolved") {
            return res.status(400).json({ success: false, message: "The risk score can only be reset while resolving an alert" });
        }

        const alert = await Alert.findById(req.params.alertId);

        if (!alert) {

            return res.status(404).json({
                success: false,
                message: "Alert not found"
            });
        }

        let resetRisk = null;
        if (resetRiskScore) {
            const resetAt = new Date();
            await RiskProfile.findOneAndUpdate(
                { userId: alert.userId },
                { $set: {
                    riskScore: 0,
                    riskLevel: "Low",
                    reasons: [],
                    activityCount: 0,
                    periodDays: 7,
                    calculatedAt: resetAt,
                    riskResetAt: resetAt,
                    alertSuppressedAt: null,
                } },
                { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
            );
            resetRisk = await calculateUserRisk(alert.userId);
            await RiskProfile.findOneAndUpdate(
                { userId: alert.userId },
                { $set: {
                    riskScore: resetRisk.riskScore,
                    riskLevel: resetRisk.riskLevel,
                    reasons: resetRisk.reasons,
                    activityCount: resetRisk.activityCount,
                    periodDays: resetRisk.periodDays,
                    calculatedAt: resetRisk.calculatedAt,
                    riskResetAt: resetAt,
                } },
                { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
            );
        }

        alert.status = status;
        await alert.save();
        await alert.populate("userId", "name email status suspendedAt suspensionReason");

        if (resetRiskScore) {
            await AdminAction.create({
                actorId: req.auth.id,
                targetUserId: alert.userId._id,
                action: "risk_reset",
                reason: "Risk score reset while resolving alert; previous activity history retained",
                alertId: alert._id,
            });
        }

        const incident = await Incident.findOne({ alertId: alert._id });
        if (incident && incident.status !== "resolved") {
            incident.timeline.push({
                type: "status",
                message: `Linked alert marked ${status} by administrator${resetRiskScore ? "; employee risk scoring restarted from this time, with prior activity preserved" : ""}`,
                actorId: req.auth.id,
            });
            await incident.save();
        }

        res.json({
            success: true,
            message: resetRiskScore ? "Alert resolved and risk score reset. Previous activity history was retained." : "Alert status updated",
            alert: { ...alert.toObject(), incident: incident ? { _id: incident._id, title: incident.title, status: incident.status, severity: incident.severity } : null },
            risk: resetRisk,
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
        if (!mongoose.isValidObjectId(req.params.alertId)) return res.status(400).json({ success: false, message: "Invalid alert reference" });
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
