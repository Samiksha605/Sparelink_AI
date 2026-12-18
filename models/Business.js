const mongoose = require("mongoose");
const {
    INDUSTRIAL_AREA_NAMES,
    BUSINESS_TYPES,
    geoPointSchemaDefinition
} = require("../config/constants");

const businessSchema = new mongoose.Schema(
    {
        ownerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true
        },

        businessName: {
            type: String,
            required: true,
            trim: true
        },

        businessType: {
            type: String,
            enum: BUSINESS_TYPES,
            required: true
        },

        contactPerson: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },

        phone: {
            type: String,
            required: true,
            trim: true
        },

        address: {
            type: String,
            required: true,
            trim: true
        },

        industrialArea: {
            type: String,
            enum: INDUSTRIAL_AREA_NAMES,
            required: true,
            trim: true,
            index: true
        },

        description: {
            type: String,
            trim: true,
            default: ""
        },

        gstNumber: {
            type: String,
            trim: true,
            uppercase: true,
            default: ""
        },

        location: geoPointSchemaDefinition,

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

// Enables location-based geospatial queries
businessSchema.index({ location: "2dsphere" });
businessSchema.index({ businessType: 1, industrialArea: 1, isActive: 1 });

const Business = mongoose.model("Business", businessSchema);

module.exports = Business;
