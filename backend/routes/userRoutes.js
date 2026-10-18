const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const Activity = require("../models/Activity");
const Device = require("../models/Device");
const Alert = require("../models/Alert");
const Incident = require("../models/Incident");
const RiskProfile = require("../models/RiskProfile");
const AdminAction = require("../models/AdminAction");
const { calculateUserRisk } = require("../services/riskService");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", requireAuth, requireAdmin, async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string"
            || !name.trim() || !email.trim() || password.length < 8 || password.length > 128
            || name.trim().length > 120 || email.trim().length > 254
            || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            return res.status(400).json({ success: false, message: "Name, email, and a password of at least 8 characters are required" });
        }
        const normalizedEmail = email.trim().toLowerCase();
        if (await User.exists({ email: normalizedEmail })) {
            return res.status(409).json({ success: false, message: "An account with this email already exists" });
        }
        const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), role: "employee" });
        res.status(201).json({ success: true, user: { id: user._id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt } });
    } catch (error) {
        console.error("User create error:", error.message);
        if (error.code === 11000) return res.status(409).json({ success: false, message: "An account with this email already exists" });
        res.status(500).json({ success: false, message: "Failed to create user" });
    }
});

router.get("/me", requireAuth, async (req, res) => {
    try {
        const user = await User.findById(req.auth.id).select("-password");
        if (!user) return res.status(404).json({ success: false, message: "Account not found" });
        const [devices, activities] = await Promise.all([
            Device.find({ userId: user._id }).sort({ lastSeen: -1 }).lean(),
            Activity.find({ userId: user._id }).sort({ timestamp: -1 }).limit(20).lean(),
        ]);
        return res.json({ success: true, user: { ...user.toObject(), devices, activities } });
    } catch (error) {
        console.error("Current user fetch error:", error.message);
        return res.status(500).json({ success: false, message: "Failed to load account data" });
    }
});


// ==========================================
// GET ALL USERS
// ==========================================

router.get("/", requireAuth, requireAdmin, async (req, res) => {

    try {

        const records = await User.find()
            .select("-password")
            .sort({ createdAt: -1 });
        const users = await Promise.all(records.map(async (user) => {
            const [risk, devices, activityCount] = await Promise.all([
                calculateUserRisk(user._id),
                Device.find({ userId: user._id }).sort({ lastSeen: -1 }).lean(),
                Activity.countDocuments({ userId: user._id }),
            ]);
            return { ...user.toObject(), riskScore: risk.riskScore, riskLevel: risk.riskLevel, riskReasons: risk.reasons,
                activityCount, devices, lastSeen: devices[0]?.lastSeen || null };
        }));

        res.json({
            success: true,
            count: users.length,
            users
        });

    } catch (error) {

        console.error(
            "Users fetch error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch users"
        });
    }
});

// Suspend or restore an employee's InsideX account. This blocks login, API
// access, monitoring uploads, and device heartbeats while preserving history.
router.patch("/:userId/access", requireAuth, requireAdmin, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid employee reference" });
        const { status, alertId = null, incidentId = null } = req.body;
        const reason = typeof req.body.reason === "string" ? req.body.reason : "";
        if (!["active", "suspended"].includes(status)) {
            return res.status(400).json({ success: false, message: "Status must be active or suspended" });
        }
        if (status === "suspended" && !reason.trim()) {
            return res.status(400).json({ success: false, message: "Provide a reason before suspending access" });
        }
        const user = await User.findById(req.params.userId);
        if (!user) return res.status(404).json({ success: false, message: "Employee not found" });
        if (user.role !== "employee") return res.status(403).json({ success: false, message: "Administrator accounts cannot be suspended here" });
        if (alertId && !mongoose.isValidObjectId(alertId)) return res.status(400).json({ success: false, message: "Invalid alert reference" });
        if (incidentId && !mongoose.isValidObjectId(incidentId)) return res.status(400).json({ success: false, message: "Invalid incident reference" });
        if (alertId && !await Alert.exists({ _id: alertId, userId: user._id })) return res.status(404).json({ success: false, message: "Alert does not belong to this employee" });
        if (incidentId && !await Incident.exists({ _id: incidentId, userId: user._id })) return res.status(404).json({ success: false, message: "Incident does not belong to this employee" });

        if (user.status !== status) {
            user.status = status;
            user.suspendedAt = status === "suspended" ? new Date() : null;
            user.suspendedBy = status === "suspended" ? req.auth.id : null;
            user.suspensionReason = status === "suspended" ? reason.trim().slice(0, 1000) : "";
            await user.save();
            await AdminAction.create({
                actorId: req.auth.id,
                targetUserId: user._id,
                action: status === "suspended" ? "suspended" : "restored",
                reason: status === "suspended" ? user.suspensionReason : reason.trim().slice(0, 1000),
                alertId: alertId || null,
                incidentId: incidentId || null,
            });
            const linkedIncident = incidentId
                ? await Incident.findOne({ _id: incidentId, userId: user._id })
                : alertId ? await Incident.findOne({ alertId, userId: user._id }) : null;
            if (linkedIncident) {
                linkedIncident.timeline.push({
                    type: "access",
                    message: `Employee access ${status === "suspended" ? "suspended" : "restored"}${reason.trim() ? `: ${reason.trim().slice(0, 1800)}` : ""}`,
                    actorId: req.auth.id,
                });
                await linkedIncident.save();
            }
        }
        await user.populate("suspendedBy", "name email");
        return res.json({ success: true, message: status === "suspended" ? "Employee access suspended" : "Employee access restored", user: user.toObject({ transform: (_doc, value) => { delete value.password; return value; } }) });
    } catch (error) {
        console.error("Employee access update error:", error.message);
        return res.status(500).json({ success: false, message: "Failed to update employee access" });
    }
});


// ==========================================
// GET ONE USER
// ==========================================

router.get("/:userId", requireAuth, requireAdmin, async (req, res) => {

    try {

        if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user reference" });

        const user = await User.findById(
            req.params.userId
        ).select("-password");

        if (!user) {

            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const [risk, devices, activities, alerts, incidents, activityCount, adminActions] = await Promise.all([
            calculateUserRisk(user._id),
            Device.find({ userId: user._id }).sort({ lastSeen: -1 }).lean(),
            Activity.find({ userId: user._id }).sort({ timestamp: -1 }).limit(20).lean(),
            Alert.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
            Incident.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
            Activity.countDocuments({ userId: user._id }),
            AdminAction.find({ targetUserId: user._id }).populate("actorId", "name email").sort({ createdAt: -1 }).limit(20).lean(),
        ]);
        res.json({
            success: true,
            user: { ...user.toObject(), risk, devices, activities, alerts, incidents, activityCount, adminActions }
        });

    } catch (error) {

        console.error(
            "User fetch error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch user"
        });
    }
});

router.delete("/:userId", requireAuth, requireAdmin, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid employee reference" });
        const user = await User.findById(req.params.userId);
        if (!user) return res.status(404).json({ success: false, message: "Employee not found" });
        if (user.role !== "employee") return res.status(403).json({ success: false, message: "Administrator accounts cannot be deleted here" });

        const [activityCount, deviceCount, alertCount, incidentCount, actionCount] = await Promise.all([
            Activity.countDocuments({ userId: user._id }),
            Device.countDocuments({ userId: user._id }),
            Alert.countDocuments({ userId: user._id }),
            Incident.countDocuments({ userId: user._id }),
            AdminAction.countDocuments({ targetUserId: user._id }),
        ]);
        if (activityCount || deviceCount || alertCount || incidentCount || actionCount) {
            return res.status(409).json({ success: false, message: "This employee has monitoring or investigation history. Keep the account so those records remain connected to the right person." });
        }

        await Promise.all([
            user.deleteOne(),
            RiskProfile.deleteOne({ userId: user._id }),
        ]);
        return res.json({ success: true, message: "Employee account deleted" });
    } catch (error) {
        console.error("Employee delete error:", error.message);
        return res.status(500).json({ success: false, message: "Failed to delete employee" });
    }
});


module.exports = router;

