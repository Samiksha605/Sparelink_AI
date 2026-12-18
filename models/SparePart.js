const mongoose = require("mongoose");
const {
    PART_CATEGORIES,
    PART_CONDITIONS,
    VERIFICATION_STATUSES,
    INDUSTRIAL_AREA_NAMES,
    geoPointSchemaDefinition
} = require("../config/constants");

const sensorSpecsSchema = new mongoose.Schema(
    {
        sensorType: { type: String, trim: true, default: undefined },
        voltageRange: { type: String, trim: true, default: undefined },
        outputType: { type: String, trim: true, default: undefined },
        mountingDiameter: { type: String, trim: true, default: undefined },
        sensingDistance: { type: String, trim: true, default: undefined },
        switchingMode: { type: String, trim: true, default: undefined },
        mountingStyle: { type: String, trim: true, default: undefined },
        connectionType: { type: String, trim: true, default: undefined },
        ipRating: { type: String, trim: true, default: undefined },
        switchingFrequency: { type: String, trim: true, default: undefined }
    },
    { _id: false }
);

const sparePartSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            index: true
        },

        brand: {
            type: String,
            required: true,
            trim: true
        },

        partNumber: {
            type: String,
            required: true,
            trim: true,
            index: true
        },

        category: {
            type: String,
            required: true,
            enum: PART_CATEGORIES
        },

        description: {
            type: String,
            trim: true,
            default: ""
        },

        price: {
            type: Number,
            required: true,
            min: 0
        },

        quantity: {
            type: Number,
            required: true,
            min: 0,
            default: 0,
            validate: {
                validator: Number.isInteger,
                message: "Quantity must be an integer"
            }
        },

        reservedQuantity: {
            type: Number,
            min: 0,
            default: 0,
            validate: {
                validator: Number.isInteger,
                message: "Reserved quantity must be an integer"
            }
        },

        lowStockThreshold: {
            type: Number,
            min: 0,
            default: 5,
            validate: {
                validator: Number.isInteger,
                message: "Low stock threshold must be an integer"
            }
        },

        unit: {
            type: String,
            trim: true,
            default: "pcs"
        },

        condition: {
            type: String,
            enum: PART_CONDITIONS,
            default: "New"
        },

        sellerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        businessId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Business",
            default: null
        },

        location: {
            type: String,
            required: true,
            trim: true
        },

        industrialArea: {
            type: String,
            enum: INDUSTRIAL_AREA_NAMES,
            default: undefined,
            index: true
        },

        geoLocation: geoPointSchemaDefinition,

        image: {
            type: String,
            default: ""
        },

        specifications: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        sensorSpecs: {
            type: sensorSpecsSchema,
            default: undefined
        },

        isActive: {
            type: Boolean,
            default: true
        },

        stockVerifiedAt: {
            type: Date,
            default: null
        },

        stockVerifiedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        verificationStatus: {
            type: String,
            enum: VERIFICATION_STATUSES,
            default: "Unverified"
        },

        aiSource: {
            provider: { type: String, trim: true, default: undefined },
            confidence: { type: Number, min: 0, max: 1, default: undefined },
            extractedAt: { type: Date, default: undefined }
        }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

sparePartSchema.virtual("availableQuantity").get(function availableQuantity() {
    const qty = Number.isFinite(this.quantity) ? this.quantity : 0;
    const reserved = Number.isFinite(this.reservedQuantity) ? this.reservedQuantity : 0;
    return Math.max(0, qty - reserved);
});

sparePartSchema.virtual("inventoryStatus").get(function inventoryStatus() {
    if (!this.isActive) {
        return "Inactive";
    }
    const available = this.availableQuantity;
    if (available <= 0) {
        return "OutOfStock";
    }
    if (available <= (this.lowStockThreshold ?? 5)) {
        return "LowStock";
    }
    return "InStock";
});

// Prevent duplicate part numbers for the same seller
sparePartSchema.index(
    { sellerId: 1, partNumber: 1 },
    { unique: true }
);
sparePartSchema.index(
    { name: "text", brand: "text", partNumber: "text", category: "text", description: "text" },
    { name: "spare_part_text_search" }
);
sparePartSchema.index({ isActive: 1, category: 1, price: 1 });
sparePartSchema.index({ isActive: 1, industrialArea: 1, verificationStatus: 1 });
sparePartSchema.index({ geoLocation: "2dsphere" });

const SparePart = mongoose.model("SparePart", sparePartSchema);

module.exports = SparePart;
