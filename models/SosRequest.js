const mongoose = require("mongoose");
const {
    PART_CATEGORIES,
    INDUSTRIAL_AREA_NAMES,
    SOS_STATUSES,
    SOS_URGENCY_LEVELS,
    geoPointSchemaDefinition
} = require("../config/constants");

const sosRequestSchema = new mongoose.Schema(
    {
        buyerId: {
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

        title: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            trim: true,
            default: ""
        },

        partName: {
            type: String,
            required: true,
            trim: true
        },

        brand: {
            type: String,
            trim: true,
            default: ""
        },

        partNumber: {
            type: String,
            trim: true,
            default: ""
        },

        category: {
            type: String,
            enum: PART_CATEGORIES,
            required: true
        },

        quantityNeeded: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "quantityNeeded must be a positive integer"
            }
        },

        requiredSpecs: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        industrialArea: {
            type: String,
            enum: INDUSTRIAL_AREA_NAMES,
            required: true,
            index: true
        },

        targetAreas: {
            type: [String],
            enum: INDUSTRIAL_AREA_NAMES,
            default: () => [...INDUSTRIAL_AREA_NAMES]
        },

        location: geoPointSchemaDefinition,

        urgency: {
            type: String,
            enum: SOS_URGENCY_LEVELS,
            default: "High"
        },

        downtimeCostPerHour: {
            type: Number,
            min: 0,
            default: 0
        },

        status: {
            type: String,
            enum: SOS_STATUSES,
            default: "Open",
            index: true
        },

        acceptedResponseId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SupplierResponse",
            default: null
        },

        responseCount: {
            type: Number,
            default: 0,
            min: 0
        },

        expiresAt: {
            type: Date,
            default: () => new Date(Date.now() + 24 * 60 * 60 * 1000)
        },

        fulfilledAt: {
            type: Date,
            default: null
        },

        cancelledAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

sosRequestSchema.index({ status: 1, industrialArea: 1, createdAt: -1 });
sosRequestSchema.index({ location: "2dsphere" });

const SosRequest = mongoose.model("SosRequest", sosRequestSchema);

module.exports = SosRequest;
