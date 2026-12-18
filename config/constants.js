const INDUSTRIAL_AREAS = Object.freeze({
    "Hingna MIDC": Object.freeze({
        name: "Hingna MIDC",
        coordinates: Object.freeze([78.9950, 21.1137]), // [longitude, latitude] reference hub
        city: "Nagpur",
        state: "Maharashtra"
    }),
    "Butibori MIDC": Object.freeze({
        name: "Butibori MIDC",
        coordinates: Object.freeze([78.9970, 20.9225]),
        city: "Nagpur",
        state: "Maharashtra"
    }),
    "MIHAN": Object.freeze({
        name: "MIHAN",
        coordinates: Object.freeze([79.0472, 21.0558]),
        city: "Nagpur",
        state: "Maharashtra"
    }),
    "Kalmeshwar MIDC": Object.freeze({
        name: "Kalmeshwar MIDC",
        coordinates: Object.freeze([78.9163, 21.2361]),
        city: "Nagpur",
        state: "Maharashtra"
    })
});

const INDUSTRIAL_AREA_NAMES = Object.freeze(Object.keys(INDUSTRIAL_AREAS));

const PART_CATEGORIES = Object.freeze([
    "Industrial Sensors",
    "Bearings",
    "Electrical Components",
    "Pneumatics",
    "Belts & Pulleys",
    "Seals & Gaskets"
]);

const BUSINESS_TYPES = Object.freeze(["Factory", "Supplier", "Other"]);
const USER_ROLES = Object.freeze(["Buyer", "Seller"]);
const PART_CONDITIONS = Object.freeze(["New", "Refurbished", "Used"]);
const VERIFICATION_STATUSES = Object.freeze(["Unverified", "Verified", "OutOfStock"]);

const SOS_STATUSES = Object.freeze(["Open", "Responded", "Fulfilled", "Cancelled", "Expired"]);
const SOS_URGENCY_LEVELS = Object.freeze(["Low", "Medium", "High", "Critical"]);
const RESPONSE_STATUSES = Object.freeze(["Pending", "Accepted", "Rejected", "Withdrawn"]);

const RESERVATION_STATUSES = Object.freeze(["Active", "Converted", "Released", "Expired"]);

const ORDER_STATUSES = Object.freeze([
    "Pending",
    "Confirmed",
    "Preparing",
    "Dispatched",
    "Delivered",
    "Cancelled"
]);

const ALLOWED_ORDER_TRANSITIONS = Object.freeze({
    Pending: Object.freeze(["Confirmed", "Cancelled"]),
    Confirmed: Object.freeze(["Preparing", "Dispatched", "Cancelled"]),
    Preparing: Object.freeze(["Dispatched", "Cancelled"]),
    Dispatched: Object.freeze(["Delivered"]),
    Delivered: Object.freeze([]),
    Cancelled: Object.freeze([])
});

const SENSOR_SPEC_KEYS = Object.freeze([
    "sensorType",
    "voltageRange",
    "outputType",
    "mountingDiameter",
    "sensingDistance",
    "switchingMode",
    "mountingStyle",
    "connectionType",
    "ipRating",
    "switchingFrequency"
]);

const normalizeIndustrialArea = (value) => {
    if (typeof value !== "string") {
        return null;
    }

    const cleaned = value.trim().toLowerCase().replace(/\s+/g, " ");
    const aliases = {
        "hingna": "Hingna MIDC",
        "hingna midc": "Hingna MIDC",
        "butibori": "Butibori MIDC",
        "butibori midc": "Butibori MIDC",
        "mihan": "MIHAN",
        "mihan sez": "MIHAN",
        "mihan nagpur": "MIHAN",
        "kalmeshwar": "Kalmeshwar MIDC",
        "kalmeshwar midc": "Kalmeshwar MIDC"
    };

    if (aliases[cleaned]) {
        return aliases[cleaned];
    }

    return INDUSTRIAL_AREA_NAMES.find((name) => name.toLowerCase() === cleaned) || null;
};

const getAreaHubCoordinates = (areaName) => {
    const normalized = normalizeIndustrialArea(areaName);
    if (!normalized) {
        return null;
    }
    return [...INDUSTRIAL_AREAS[normalized].coordinates];
};

const geoPointSchemaDefinition = {
    type: {
        type: String,
        enum: ["Point"]
    },
    coordinates: {
        type: [Number],
        default: undefined,
        validate: {
            validator: (coords) =>
                coords === undefined ||
                (Array.isArray(coords) &&
                    coords.length === 2 &&
                    coords.every(Number.isFinite) &&
                    coords[0] >= -180 &&
                    coords[0] <= 180 &&
                    coords[1] >= -90 &&
                    coords[1] <= 90),
            message: "Coordinates must be [longitude, latitude] within valid ranges"
        }
    }
};

module.exports = {
    INDUSTRIAL_AREAS,
    INDUSTRIAL_AREA_NAMES,
    PART_CATEGORIES,
    BUSINESS_TYPES,
    USER_ROLES,
    PART_CONDITIONS,
    VERIFICATION_STATUSES,
    SOS_STATUSES,
    SOS_URGENCY_LEVELS,
    RESPONSE_STATUSES,
    RESERVATION_STATUSES,
    ORDER_STATUSES,
    ALLOWED_ORDER_TRANSITIONS,
    SENSOR_SPEC_KEYS,
    normalizeIndustrialArea,
    getAreaHubCoordinates,
    geoPointSchemaDefinition
};
