const mongoose = require("mongoose");
const { RESPONSE_STATUSES } = require("../config/constants");

const supplierResponseSchema = new mongoose.Schema(
    {
        sosRequestId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SosRequest",
            required: true,
            index: true
        },

        supplierId: {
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
            default: null
        },

        quotedPrice: {
            type: Number,
            required: true,
            min: 0
        },

        availableQuantity: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "availableQuantity must be a positive integer"
            }
        },

        estimatedEtaMinutes: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "estimatedEtaMinutes must be a positive integer"
            }
        },

        physicalStockConfirmed: {
            type: Boolean,
            default: false
        },

        stockConfirmedAt: {
            type: Date,
            default: null
        },

        stockConfirmedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        compatibility: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        notes: {
            type: String,
            trim: true,
            default: ""
        },

        status: {
            type: String,
            enum: RESPONSE_STATUSES,
            default: "Pending",
            index: true
        }
    },
    {
        timestamps: true
    }
);

// Multiple distinct suppliers can respond; each supplier maintains one response per SOS
supplierResponseSchema.index(
    { sosRequestId: 1, supplierId: 1 },
    { unique: true }
);

const SupplierResponse = mongoose.model("SupplierResponse", supplierResponseSchema);

module.exports = SupplierResponse;
