const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");
const { calculateUserRisk, calculateBehavior } = require("../services/riskService");
const { getModelStatus } = require("../services/mlService");

const router = express.Router();

router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const users = await User.find({ role: "employee" }).select("name email role createdAt").sort({ name: 1 }).lean();
    const risks = await Promise.all(users.map((user) => calculateUserRisk(user._id)));
    res.json({ success: true, analysis: getModelStatus(), users: users.map((user, index) => ({ ...user, risk: risks[index] })) });
  } catch (error) {
    console.error("Risk summary error:", error.message);
    res.status(500).json({ success: false, message: "Failed to calculate risk summary" });
  }
});

router.get("/:userId", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid employee reference" });
    const days = Math.min(Math.max(Number.parseInt(req.query.days, 10) || 7, 1), 90);
    const risk = await calculateUserRisk(req.params.userId, days);
    res.json({ success: true, risk });
  } catch (error) {
    console.error("Risk API error:", error.message);
    res.status(500).json({ success: false, message: "Failed to calculate risk" });
  }
});

router.get("/:userId/behavior", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid employee reference" });
    const days = Math.min(Math.max(Number.parseInt(req.query.days, 10) || 7, 1), 30);
    const behavior = await calculateBehavior(req.params.userId, days);
    res.json({ success: true, days, behavior });
  } catch (error) {
    console.error("Behavior API error:", error.message);
    res.status(500).json({ success: false, message: "Failed to calculate behavior comparison" });
  }
});

module.exports = router;
