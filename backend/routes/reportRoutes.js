const express = require("express");
const Activity = require("../models/Activity");
const Alert = require("../models/Alert");
const Device = require("../models/Device");
const Incident = require("../models/Incident");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();
const reportModels = { activities: Activity, alerts: Alert, incidents: Incident, devices: Device };

router.get("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const endText = req.query.end || new Date().toISOString().slice(0, 10);
    const startText = req.query.start || new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`))
      && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
    if (!validDate(startText) || !validDate(endText)) {
      return res.status(400).json({ success: false, message: "Choose a valid report date range" });
    }
    const end = new Date(`${endText}T23:59:59.999Z`);
    const start = new Date(`${startText}T00:00:00.000Z`);
    if (start > end || end - start > 366 * 86400000) return res.status(400).json({ success: false, message: "Report range must be valid and no longer than 366 days" });
    const type = String(req.query.type || "activities").toLowerCase();
    if (!reportModels[type]) return res.status(400).json({ success: false, message: "Unsupported report type" });
    const filter = type === "devices" ? {} : { [type === "activities" ? "timestamp" : "createdAt"]: { $gte: start, $lte: end } };
    const Model = reportModels[type];
    let rowQuery = Model.find(filter).sort({ [type === "activities" ? "timestamp" : "createdAt"]: -1 }).limit(500);
    if (type === "alerts" || type === "incidents") rowQuery = rowQuery.populate("userId", "name email");
    const [rows, activityCount, alertCount, incidentCount, deviceCount, activityTrend] = await Promise.all([
      rowQuery.lean(),
      Activity.countDocuments({ timestamp: { $gte: start, $lte: end } }),
      Alert.countDocuments({ createdAt: { $gte: start, $lte: end } }),
      Incident.countDocuments({ createdAt: { $gte: start, $lte: end } }),
      Device.countDocuments(),
      Activity.aggregate([
        { $match: { timestamp: { $gte: start, $lte: end } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp" } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    res.json({ success: true, report: { type, start, end, total: rows.length, summary: { activityCount, alertCount, incidentCount, deviceCount }, activityTrend, rows } });
  } catch (error) {
    console.error("Report generation error:", error.message);
    res.status(500).json({ success: false, message: "Failed to generate report" });
  }
});

module.exports = router;
