const mongoose = require("mongoose");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+]?[\d\s\-()]{7,20}$/;

const isValidObjectId = (value) => {
    if (!value) {
        return false;
    }

    if (value instanceof mongoose.Types.ObjectId) {
        return true;
    }

    if (typeof value !== "string") {
        return false;
    }

    return mongoose.Types.ObjectId.isValid(value) &&
        new mongoose.Types.ObjectId(value).toString() === value;
};

const isNonEmptyString = (value) => {
    return typeof value === "string" && value.trim().length > 0;
};

const isValidEmail = (value) => {
    return typeof value === "string" && EMAIL_REGEX.test(value.trim());
};

const isValidPhone = (value) => {
    if (typeof value !== "string") {
        return false;
    }

    const trimmed = value.trim();
    const digitsOnly = trimmed.replace(/\D/g, "");
    return PHONE_REGEX.test(trimmed) && digitsOnly.length >= 7 && digitsOnly.length <= 15;
};

const parseStrictNumber = (value) => {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
    }

    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed === "") {
            return null;
        }
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
};

const parseStrictNonNegativeNumber = (value) => {
    const parsed = parseStrictNumber(value);
    if (parsed === null || parsed < 0) {
        return null;
    }
    return parsed;
};

const parseStrictNonNegativeInteger = (value) => {
    const parsed = parseStrictNumber(value);
    if (parsed === null || parsed < 0 || !Number.isInteger(parsed)) {
        return null;
    }
    return parsed;
};

const isPlainObject = (value) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
};

const hasUnsafeMongoKeys = (value, maxDepth = 5, currentDepth = 0) => {
    if (currentDepth > maxDepth) {
        return true;
    }

    if (Array.isArray(value)) {
        return value.some((item) => hasUnsafeMongoKeys(item, maxDepth, currentDepth + 1));
    }

    if (value !== null && typeof value === "object") {
        if (!isPlainObject(value)) {
            return true;
        }

        for (const key of Object.keys(value)) {
            if (key.startsWith("$") || key.includes(".") || key === "__proto__" || key === "constructor" || key === "prototype") {
                return true;
            }
            if (hasUnsafeMongoKeys(value[key], maxDepth, currentDepth + 1)) {
                return true;
            }
        }
    }

    return false;
};

const sanitizeImagePath = (value) => {
    if (value === undefined || value === null || value === "") {
        return { valid: true, value: "" };
    }

    if (typeof value !== "string") {
        return { valid: false, value: "" };
    }

    const trimmed = value.trim();
    if (trimmed === "") {
        return { valid: true, value: "" };
    }

    // Allow relative uploaded paths without directory traversal
    if (trimmed.startsWith("/uploads/")) {
        if (trimmed.includes("..") || trimmed.includes("\\")) {
            return { valid: false, value: "" };
        }
        return { valid: true, value: trimmed };
    }

    // Allow http/https URLs only
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return { valid: true, value: trimmed };
        }
    } catch {
        // Invalid URL
    }

    return { valid: false, value: "" };
};

module.exports = {
    isValidObjectId,
    isNonEmptyString,
    isValidEmail,
    isValidPhone,
    parseStrictNumber,
    parseStrictNonNegativeNumber,
    parseStrictNonNegativeInteger,
    isPlainObject,
    hasUnsafeMongoKeys,
    sanitizeImagePath
};
