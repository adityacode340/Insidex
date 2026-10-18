require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const activityRoutes = require("./routes/activityRoutes");
const riskRoutes = require("./routes/riskRoutes");
const alertRoutes = require("./routes/alertRoutes");
const userRoutes = require("./routes/userRoutes");
const deviceRoutes = require("./routes/deviceRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const incidentRoutes = require("./routes/incidentRoutes");
const reportRoutes = require("./routes/reportRoutes");
const meRoutes = require("./routes/meRoutes");

const app = express();
app.disable("x-powered-by");

const configuredOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true; // Native agent requests do not send Origin.
  if (origin === "null") return true; // Packaged Electron file:// frontend.
  if (configuredOrigins.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    return ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname) && ["http:", "https:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(cors({
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by this backend"));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600,
}));
app.use(express.json({ limit: "64kb", strict: true }));

app.get("/api/health", (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  return res.status(databaseReady ? 200 : 503).json({
    success: databaseReady,
    status: databaseReady ? "ready" : "database_unavailable",
    message: databaseReady ? "InsideX backend is ready" : "InsideX backend is waiting for its database",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/risk", riskRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/users", userRoutes);
app.use("/api/devices", deviceRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/me", meRoutes);

app.use((_req, res) => res.status(404).json({ success: false, message: "Route not found" }));
app.use((error, _req, res, _next) => {
  if (error.type === "entity.too.large") return res.status(413).json({ success: false, message: "Request body is too large" });
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ success: false, message: "Request body must contain valid JSON" });
  }
  if (error.message === "Origin is not allowed by this backend") {
    return res.status(403).json({ success: false, message: "This application origin is not allowed" });
  }
  console.error("Unhandled request error:", error.message);
  return res.status(500).json({ success: false, message: "An unexpected server error occurred" });
});

function validateEnvironment() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required in backend/.env");
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters in backend/.env");
  }
  if (!process.env.PORT || !/^\d+$/.test(process.env.PORT) || Number(process.env.PORT) < 1 || Number(process.env.PORT) > 65535) {
    if (process.env.PORT) throw new Error("PORT must be an integer from 1 to 65535");
  }
  if (!process.env.ADMIN_NAME || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    console.warn("Bootstrap admin credentials are incomplete; configure ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD before demo sign-in.");
  }
}

async function startServer() {
  validateEnvironment();
  await connectDB();
  const port = Number(process.env.PORT || 5000);
  return new Promise((resolve, reject) => {
    const server = app.listen(port, "0.0.0.0", () => {
      console.log(`InsideX backend ready on port ${port}`);
      resolve(server);
    });
    server.once("error", reject);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`InsideX backend startup failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { app, startServer, validateEnvironment, isAllowedOrigin };
