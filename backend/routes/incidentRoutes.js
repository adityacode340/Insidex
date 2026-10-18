const express = require("express");
const Incident = require("../models/Incident");
const User = require("../models/User");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const incidents = await Incident.find().populate("userId", "name email status suspendedAt suspensionReason").populate("createdBy", "name email").sort({ createdAt: -1 }).lean();
    res.json({ success: true, incidents });
  } catch (error) {
    console.error("Incident list error:", error.message);
    res.status(500).json({ success: false, message: "Failed to load incidents" });
  }
});

router.post("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { title, description, userId, alertId, severity } = req.body;
    if (!title?.trim() || !userId) return res.status(400).json({ success: false, message: "Title and user are required" });
    const userExists = await User.exists({ _id: userId });
    if (!userExists) return res.status(404).json({ success: false, message: "User not found" });
    const incident = await Incident.create({ title, description, userId, alertId: alertId || null, severity, createdBy: req.auth.id });
    await incident.populate("userId", "name email");
    res.status(201).json({ success: true, incident });
  } catch (error) {
    console.error("Incident create error:", error.message);
    res.status(500).json({ success: false, message: "Failed to create incident" });
  }
});

router.patch("/:incidentId/status", requireAuth, requireAdmin, async (req, res) => {
  try {
    const allowed = ["open", "investigating", "resolved"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ success: false, message: "Invalid incident status" });
    const incident = await Incident.findByIdAndUpdate(req.params.incidentId, { status: req.body.status }, { returnDocument: "after", runValidators: true })
      .populate("userId", "name email").populate("createdBy", "name email");
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    res.json({ success: true, incident });
  } catch (error) {
    console.error("Incident update error:", error.message);
    res.status(500).json({ success: false, message: "Failed to update incident" });
  }
});

router.delete("/:incidentId", requireAuth, requireAdmin, async (req, res) => {
  try {
    const incident = await Incident.findByIdAndDelete(req.params.incidentId);
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    res.json({ success: true, message: "Incident deleted" });
  } catch (error) {
    console.error("Incident delete error:", error.message);
    res.status(500).json({ success: false, message: "Failed to delete incident" });
  }
});

module.exports = router;
