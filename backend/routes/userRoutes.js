const express = require("express");
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const Activity = require("../models/Activity");
const Device = require("../models/Device");
const Alert = require("../models/Alert");
const Incident = require("../models/Incident");
const { calculateUserRisk } = require("../services/riskService");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", requireAuth, requireAdmin, async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name?.trim() || !email?.trim() || !password || password.length < 8) {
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


// ==========================================
// GET ONE USER
// ==========================================

router.get("/:userId", requireAuth, requireAdmin, async (req, res) => {

    try {

        const user = await User.findById(
            req.params.userId
        ).select("-password");

        if (!user) {

            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const [risk, devices, activities, alerts, incidents, activityCount] = await Promise.all([
            calculateUserRisk(user._id),
            Device.find({ userId: user._id }).sort({ lastSeen: -1 }).lean(),
            Activity.find({ userId: user._id }).sort({ timestamp: -1 }).limit(20).lean(),
            Alert.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
            Incident.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
            Activity.countDocuments({ userId: user._id }),
        ]);
        res.json({
            success: true,
            user: { ...user.toObject(), risk, devices, activities, alerts, incidents, activityCount }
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


module.exports = router;

