const Activity = require("../models/Activity");
const Alert = require("../models/Alert");
const RiskProfile = require("../models/RiskProfile");

const riskLevelFor = (score) => score >= 70 ? "Critical" : score >= 40 ? "High" : score >= 20 ? "Medium" : "Low";

async function calculateUserRisk(userId, days = 7) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const profile = await RiskProfile.findOne({ userId }).select("riskResetAt").lean();
  const resetAt = profile?.riskResetAt ? new Date(profile.riskResetAt) : null;
  const effectiveSince = resetAt && resetAt > since ? resetAt : since;
  const activities = await Activity.find({ userId, timestamp: { $gte: effectiveSince } }).sort({ timestamp: -1 }).limit(1000).lean();
  let score = 0;
  const reasons = [];
  const addReason = (points, reason, count = 1) => {
    score += points * count;
    if (count) reasons.push(`${reason}${count > 1 ? ` (${count})` : ""}`);
  };
  const usb = activities.filter((item) => item.activityType === "usb" && item.action === "device_connected").length;
  const deletions = activities.filter((item) => item.action === "file_deleted").length;
  const sensitiveProcesses = activities.filter((item) => {
    const name = item.details?.process_name?.toLowerCase() || "";
    return ["powershell", "cmd.exe", "wscript", "cscript"].some((needle) => name.includes(needle));
  }).length;
  const offHours = activities.filter((item) => {
    const hour = new Date(item.timestamp).getHours();
    // Agent login/logout records come from polling Windows' current session list,
    // so their timestamps are observations rather than authoritative sign-in times.
    return item.activityType === "login" && item.action !== "user_login" && (hour < 6 || hour >= 22);
  }).length;
  addReason(25, "Removable device connected", usb);
  addReason(8, "File deletion detected", deletions);
  addReason(15, "Administrative command process started", sensitiveProcesses);
  addReason(10, "Login outside usual hours", offHours);
  score = Math.min(score, 100);
  const riskLevel = riskLevelFor(score);
  return { userId: String(userId), riskScore: score, riskLevel, reasons, activityCount: activities.length, lastActivityAt: activities[0]?.timestamp || null, periodDays: days, riskResetAt: resetAt, calculatedAt: new Date() };
}

async function evaluateAndAlert(userId, { forceAlert = false } = {}) {
  const risk = await calculateUserRisk(userId);
  const profile = await RiskProfile.findOneAndUpdate(
    { userId },
    { $set: { riskScore: risk.riskScore, riskLevel: risk.riskLevel, reasons: risk.reasons,
      activityCount: risk.activityCount, periodDays: risk.periodDays, calculatedAt: risk.calculatedAt } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  const elevated = risk.riskLevel === "High" || risk.riskLevel === "Critical";
  if (elevated && profile.alertSuppressedAt) {
    if (!forceAlert && (!risk.lastActivityAt || new Date(risk.lastActivityAt) <= new Date(profile.alertSuppressedAt))) return risk;
    await RiskProfile.updateOne({ userId }, { $unset: { alertSuppressedAt: 1 } });
  }
  if (!elevated && profile.alertSuppressedAt) {
    await RiskProfile.updateOne({ userId }, { $unset: { alertSuppressedAt: 1 } });
  }
  // USB insertion is a discrete event admins should review even when the
  // employee's aggregate rule score remains Medium.
  if (elevated || forceAlert) {
    await Alert.findOneAndUpdate(
      { userId, status: "active" },
      { $set: { riskScore: risk.riskScore, riskLevel: risk.riskLevel, reasons: risk.reasons } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
  }
  return risk;
}

async function calculateBehavior(userId, days = 7) {
  const now = new Date();
  const currentStart = new Date(now.getTime() - days * 86400000);
  const baselineStart = new Date(currentStart.getTime() - days * 86400000);
  const activities = await Activity.find({ userId, timestamp: { $gte: baselineStart, $lte: now } }).select("activityType action timestamp").lean();
  const groups = [
    { key: "login", label: "Login events", match: (activity) => activity.activityType === "login" || activity.activityType === "logout" },
    { key: "file", label: "File events", match: (activity) => activity.activityType === "file" },
    { key: "process", label: "Application starts", match: (activity) => activity.activityType === "process" },
    { key: "usb", label: "USB events", match: (activity) => activity.activityType === "usb" },
  ];
  return groups.map((group) => {
    const events = activities.filter(group.match);
    const current = events.filter((event) => new Date(event.timestamp) >= currentStart).length;
    const baseline = events.filter((event) => new Date(event.timestamp) < currentStart).length;
    const ratio = baseline === 0 ? null : current / baseline;
    return { key: group.key, label: group.label, baseline, current, baselineAvailable: baseline > 0,
      deviation: ratio === null ? null : Number(((ratio - 1) * 100).toFixed(1)),
      status: ratio === null ? "No baseline" : ratio >= 3 ? "High" : ratio >= 1.75 ? "Medium" : "Low" };
  });
}

module.exports = { calculateUserRisk, calculateBehavior, evaluateAndAlert, riskLevelFor };
