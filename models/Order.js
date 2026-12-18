const mongoose = require("mongoose");
const { ORDER_STATUSES } = require("../config/constants");

const statusHistorySchema = new mongoose.Schema(
    {
        status: {
            type: String,
            enum: ORDER_STATUSES,
            required: true
        },
        changedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        note: {
            type: String,
            trim: true,
            default: ""
        },
        at: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        orderNumber: {
            type: String,
            required: true,
            unique: true
        },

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

        businessId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Business",
            default: null
        },

        sparePartId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SparePart",
            required: true
        },

        reservationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Reservation",
            default: null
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
            enum: ORDER_STATUSES,
            default: "Pending",
            index: true
        },

        stockDeducted: {
            type: Boolean,
            default: false
        },

        stockReservedForOrder: {
            type: Boolean,
            default: false
        },

        deliveryAddress: {
            type: String,
            trim: true,
            default: ""
        },

        notes: {
            type: String,
            trim: true,
            default: ""
        },

        statusHistory: {
            type: [statusHistorySchema],
            default: []
        },

        fulfilledAt: {
            type: Date,
            default: null
        },

        cancelledAt: {
            type: Date,
            default: null
        },

        cancellationReason: {
            type: String,
            trim: true,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ sellerId: 1, createdAt: -1 });

const Order = mongoose.model("Order", orderSchema);

module.exports = Order;
