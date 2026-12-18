const express = require("express");
const router = express.Router();

const {
    listNotifications,
    markAsRead,
    markAllAsRead
} = require("../controllers/notificationController");
const { protect } = require("../middleware/authMiddleware");

router.get("/", protect, listNotifications);
router.patch("/read-all", protect, markAllAsRead);
router.patch("/:id/read", protect, markAsRead);

module.exports = router;
