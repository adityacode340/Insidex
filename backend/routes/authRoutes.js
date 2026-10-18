const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");
const { loginRateLimit } = require("../middleware/rateLimit");

const router = express.Router();


// REGISTER
router.post("/register", requireAuth, requireAdmin, async (req, res) => {
    try {
        const { name, email, password } = req.body || {};

        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string"
            || !name.trim() || !email.trim() || !password || password.length < 8 || password.length > 128
            || name.trim().length > 120 || email.trim().length > 254
            || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            return res.status(400).json({
                success: false,
                message: "Name, email and password are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const existingUser = await User.findOne({ email: normalizedEmail });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "User already exists"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role: "employee"
        });

        res.status(201).json({
            success: true,
            message: "User registered successfully",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Employee registration error:", error.message);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
});


// LOGIN
router.post("/login", loginRateLimit, async (req, res) => {
    try {
        const { email, password, role } = req.body || {};

        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password || email.length > 254 || password.length > 128
            || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            return res.status(400).json({ success: false, message: "Email and password are required" });
        }
        if (role && !["admin", "employee"].includes(role)) {
            return res.status(400).json({ success: false, message: "Choose Admin or Employee to continue" });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase() });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({ success: false, message: "Server authentication is not configured" });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        if (role && user.role !== role) {
            return res.status(403).json({
                success: false,
                message: `These credentials do not match the selected ${role} login. Choose ${user.role === "admin" ? "Admin" : "Employee"} or check the account credentials.`
            });
        }

        if (user.status === "suspended") {
            return res.status(403).json({ success: false, code: "ACCOUNT_SUSPENDED", message: "This account is suspended. Contact an administrator." });
        }

        const token = jwt.sign(
            {
                id: user._id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        res.json({
            success: true,
            message: "Login successful",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                status: user.status
            }
        });

    } catch (error) {
        console.error("Sign-in error:", error.message);

        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
});


module.exports = router;
