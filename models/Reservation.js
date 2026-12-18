const mongoose = require("mongoose");
const { RESERVATION_STATUSES } = require("../config/constants");

const reservationSchema = new mongoose.Schema(
    {
        buyerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        sellerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        sparePartId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SparePart",
            required: true,
            index: true
        },

        sosRequestId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SosRequest",
            default: null
        },

        responseId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SupplierResponse",
            default: null
        },

        idempotencyKey: {
            type: String,
            trim: true,
            default: undefined
        },

        quantity: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "quantity must be a positive integer"
            }
        },

        unitPrice: {
            type: Number,
            required: true,
            min: 0
        },

        totalAmount: {
            type: Number,
            required: true,
            min: 0
        },

        status: {
            type: String,
            enum: RESERVATION_STATUSES,
            default: "Active",
            index: true
        },

        expiresAt: {
            type: Date,
            required: true,
            index: true
        },

        releasedAt: {
            type: Date,
            default: null
        },

        convertedOrderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            default: null
        },

        notes: {
            type: String,
            trim: true,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

reservationSchema.index(
    { buyerId: 1, idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: { idempotencyKey: { $type: "string" } }
    }
);
reservationSchema.index({ status: 1, expiresAt: 1 });

const Reservation = mongoose.model("Reservation", reservationSchema);

module.exports = Reservation;
