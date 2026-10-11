// Compatibility exports for callers that used the original risk-engine module.
// Scores are computed from recorded InsideX events by riskService.
const { calculateUserRisk, evaluateAndAlert, riskLevelFor } = require("./riskService");

module.exports = {
  calculateRisk: calculateUserRisk,
  calculateUserRisk,
  evaluateAndAlert,
  riskLevelFor,
};
