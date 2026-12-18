const Notification = require("../models/Notification");
const { isValidObjectId } = require("../utils/validation");

// GET /api/notifications
const listNotifications = async (req, res, next) => {
    try {
        const filter = { recipientId: req.user.userId };
        if (req.query.unreadOnly === "true") {
            filter.isRead = false;
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
        const skip = (page - 1) * limit;

        const [notifications, total, unreadCount] = await Promise.all([
            Notification.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Notification.countDocuments(filter),
            Notification.countDocuments({ recipientId: req.user.userId, isRead: false })
        ]);

        return res.status(200).json({
            success: true,
            count: notifications.length,
            total,
            unreadCount,
            page,
            totalPages: Math.ceil(total / limit) || 1,
            notifications
        });
    } catch (error) {
        return next(error);
    }
};

// PATCH /api/notifications/:id/read
const markAsRead = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID format"
            });
        }

        const notification = await Notification.findOneAndUpdate(
            { _id: req.params.id, recipientId: req.user.userId },
            { $set: { isRead: true, readAt: new Date() } },
            { returnDocument: "after" }
        );

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        return res.status(200).json({
            success: true,
            notification
        });
    } catch (error) {
        return next(error);
    }
};

// PATCH /api/notifications/read-all
const markAllAsRead = async (req, res, next) => {
    try {
        const result = await Notification.updateMany(
            { recipientId: req.user.userId, isRead: false },
            { $set: { isRead: true, readAt: new Date() } }
        );

        return res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            updatedCount: result.modifiedCount ?? 0
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    listNotifications,
    markAsRead,
    markAllAsRead
};
