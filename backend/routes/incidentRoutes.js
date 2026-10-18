const express = require("express");
const Incident = require("../models/Incident");
const User = require("../models/User");
const Alert = require("../models/Alert");
const mongoose = require("mongoose");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const incidents = await Incident.find().populate("userId", "name email status suspendedAt suspensionReason").populate("createdBy", "name email").populate("timeline.actorId", "name email").sort({ createdAt: -1 }).lean();
    res.json({ success: true, incidents });
  } catch (error) {
    console.error("Incident list error:", error.message);
    res.status(500).json({ success: false, message: "Failed to load incidents" });
  }
});

router.post("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const { title, description, userId, alertId, severity } = body;
    if (typeof title !== "string" || !title.trim() || title.length > 160 || !userId
      || (description !== undefined && (typeof description !== "string" || description.length > 2000))
      || (severity !== undefined && !["Low", "Medium", "High", "Critical"].includes(severity))) {
      return res.status(400).json({ success: false, message: "Title, employee, description, or severity is missing or invalid" });
    }
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ success: false, message: "Invalid employee account" });
    const employee = await User.findOne({ _id: userId, role: "employee" });
    if (!employee) return res.status(404).json({ success: false, message: "Employee account not found" });
    let alert = null;
    if (alertId) {
      if (!mongoose.isValidObjectId(alertId)) return res.status(400).json({ success: false, message: "Invalid alert reference" });
      alert = await Alert.findOne({ _id: alertId, userId });
      if (!alert) return res.status(404).json({ success: false, message: "Alert does not belong to this employee" });
      const existing = await Incident.findOne({ alertId });
      if (existing) return res.status(409).json({ success: false, message: "An incident is already linked to this alert", incidentId: existing._id });
    }
    const incident = await Incident.create({
      title: title.trim().slice(0, 160), description: typeof description === "string" ? description.trim().slice(0, 2000) : "",
      userId, alertId: alert?._id || null, severity: severity || alert?.riskLevel || "Medium", createdBy: req.auth.id,
      timeline: [{ type: "created", message: alert ? `Incident opened from ${alert.riskLevel} alert` : "Incident created by administrator", actorId: req.auth.id }],
    });
    if (alert && alert.status === "active") alert.status = "reviewed";
    if (alert) await alert.save();
    await incident.populate([{ path: "userId", select: "name email status suspendedAt suspensionReason" }, { path: "createdBy", select: "name email" }, { path: "timeline.actorId", select: "name email" }]);
    res.status(201).json({ success: true, incident });
  } catch (error) {
    console.error("Incident create error:", error.message);
    res.status(500).json({ success: false, message: "Failed to create incident" });
  }
});

router.patch("/:incidentId/status", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.incidentId)) return res.status(400).json({ success: false, message: "Invalid incident reference" });
    const allowed = ["open", "investigating", "resolved"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ success: false, message: "Invalid incident status" });
    const incident = await Incident.findById(req.params.incidentId);
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    const previousStatus = incident.status;
    incident.status = req.body.status;
    if (previousStatus !== incident.status) {
      incident.timeline.push({ type: "status", message: `Status changed from ${previousStatus} to ${incident.status}`, actorId: req.auth.id });
      await incident.save();
      if (incident.alertId) await Alert.updateOne({ _id: incident.alertId }, { $set: { status: incident.status === "resolved" ? "resolved" : "reviewed" } });
    }
    await incident.populate([{ path: "userId", select: "name email status suspendedAt suspensionReason" }, { path: "createdBy", select: "name email" }, { path: "timeline.actorId", select: "name email" }]);
    res.json({ success: true, incident });
  } catch (error) {
    console.error("Incident update error:", error.message);
    res.status(500).json({ success: false, message: "Failed to update incident" });
  }
});

router.post("/:incidentId/notes", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.incidentId)) return res.status(400).json({ success: false, message: "Invalid incident reference" });
    const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
    if (!message || message.length > 2000) return res.status(400).json({ success: false, message: "Response note must be between 1 and 2000 characters" });
    const incident = await Incident.findById(req.params.incidentId);
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    incident.timeline.push({ type: "note", message, actorId: req.auth.id });
    await incident.save();
    await incident.populate([{ path: "userId", select: "name email status suspendedAt suspensionReason" }, { path: "createdBy", select: "name email" }, { path: "timeline.actorId", select: "name email" }]);
    res.json({ success: true, incident });
  } catch (error) {
    console.error("Incident note error:", error.message);
    res.status(500).json({ success: false, message: "Failed to add response note" });
  }
});

router.delete("/:incidentId", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.incidentId)) return res.status(400).json({ success: false, message: "Invalid incident reference" });
    const incident = await Incident.findByIdAndDelete(req.params.incidentId);
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    res.json({ success: true, message: "Incident deleted" });
  } catch (error) {
    console.error("Incident delete error:", error.message);
    res.status(500).json({ success: false, message: "Failed to delete incident" });
  }
});

module.exports = router;
