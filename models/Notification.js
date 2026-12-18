const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
    {
        recipientId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        type: {
            type: String,
            required: true,
            trim: true,
            enum: [
                "SOS_CREATED",
                "SOS_RESPONSE",
                "SOS_STOCK_CONFIRMED",
                "SOS_ACCEPTED",
                "RESERVATION_CREATED",
                "RESERVATION_RELEASED",
                "RESERVATION_EXPIRED",
                "ORDER_CREATED",
                "ORDER_UPDATED",
                "ORDER_CANCELLED",
                "ORDER_DELIVERED",
                "LOW_STOCK",
                "SYSTEM"
            ]
        },

        title: {
            type: String,
            required: true,
            trim: true
        },

        message: {
            type: String,
            required: true,
            trim: true
        },

        data: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        isRead: {
            type: Boolean,
            default: false,
            index: true
        },

        readAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

const Notification = mongoose.model("Notification", notificationSchema);

module.exports = Notification;
