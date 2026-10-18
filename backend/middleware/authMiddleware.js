const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function requireAuth(req, res, next) {
  const authorization = req.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || !process.env.JWT_SECRET) {
    return res.status(401).json({ success: false, message: "Please sign in to continue" });
  }
  try {
    req.auth = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ success: false, message: "Your session expired. Please sign in again." });
  }
  try {
    const user = await User.findById(req.auth.id).select("role status").lean();
    if (!user) return res.status(401).json({ success: false, message: "Account not found. Please sign in again." });
    if (user.status === "suspended") return res.status(403).json({ success: false, code: "ACCOUNT_SUSPENDED", message: "Account access is suspended. Contact an administrator." });
    req.auth.role = user.role;
    return next();
  } catch (error) {
    return res.status(503).json({ success: false, message: "Account status could not be verified. Please try again." });
  }
}

function requireAdmin(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ success: false, message: "Administrator access is required" });
  }
  return next();
}

module.exports = { requireAuth, requireAdmin };
