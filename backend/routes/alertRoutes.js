const express = require("express");
const Alert = require("../models/Alert");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();


// Get all alerts
router.get("/", requireAuth, requireAdmin, async (req, res) => {

    try {

        const alerts = await Alert.find()
            .populate("userId", "name email")
            .sort({ createdAt: -1 })
            .limit(100);

        res.json({
            success: true,
            count: alerts.length,
            alerts
        });

    } catch (error) {

        console.error(
            "Alert fetch error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch alerts"
        });
    }
});


// Get alerts for one user
router.get("/user/:userId", requireAuth, requireAdmin, async (req, res) => {

    try {

        const alerts = await Alert.find({
            userId: req.params.userId
        })
        .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: alerts.length,
            alerts
        });

    } catch (error) {

        console.error(
            "User alert fetch error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch user alerts"
        });
    }
});

// ==========================================
// UPDATE ALERT STATUS
// ==========================================

router.put("/:alertId/status", requireAuth, requireAdmin, async (req, res) => {

    try {

        const { status } = req.body;

        const allowedStatuses = [
            "active",
            "reviewed",
            "resolved"
        ];

        if (!allowedStatuses.includes(status)) {

            return res.status(400).json({
                success: false,
                message: "Invalid alert status"
            });
        }

        const alert = await Alert.findByIdAndUpdate(
            req.params.alertId,
            {
                status: status
            },
            {
                returnDocument: "after"
            }
        ).populate("userId", "name email");

        if (!alert) {

            return res.status(404).json({
                success: false,
                message: "Alert not found"
            });
        }

        res.json({
            success: true,
            message: "Alert status updated",
            alert
        });

    } catch (error) {

        console.error(
            "Alert update error:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Failed to update alert"
        });
    }
});

module.exports = router;
