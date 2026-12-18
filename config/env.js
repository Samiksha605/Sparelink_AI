const DEFAULT_DEV_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://localhost:4173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:4173"
];

const parsePositiveInt = (value, fallback) => {
    if (value === undefined || value === "") {
        return fallback;
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        return null;
    }

    return parsed;
};

const getAllowedCorsOrigins = () => {
    const raw = process.env.CORS_ORIGIN;
    const nodeEnv = process.env.NODE_ENV || "development";

    if (typeof raw === "string" && raw.trim().length > 0) {
        return raw
            .split(",")
            .map((origin) => origin.trim())
            .filter(Boolean);
    }

    if (nodeEnv === "production") {
        return [];
    }

    return DEFAULT_DEV_ORIGINS;
};

const validateEnv = () => {
    const errors = [];
    const warnings = [];

    const mongoUri = process.env.MONGO_URI;
    if (typeof mongoUri !== "string" || mongoUri.trim().length === 0) {
        errors.push("MONGO_URI is required");
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (typeof jwtSecret !== "string" || jwtSecret.trim().length === 0) {
        errors.push("JWT_SECRET is required");
    } else if (jwtSecret.trim().length < 16) {
        warnings.push("JWT_SECRET should be at least 16 characters long");
    }

    if (process.env.PORT !== undefined && process.env.PORT !== "") {
        const port = Number(process.env.PORT);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            errors.push("PORT must be an integer between 1 and 65535");
        }
    }

    if (process.env.MAX_UPLOAD_MB !== undefined && process.env.MAX_UPLOAD_MB !== "") {
        if (parsePositiveInt(process.env.MAX_UPLOAD_MB, null) === null) {
            errors.push("MAX_UPLOAD_MB must be a positive integer");
        }
    }

    const nodeEnv = process.env.NODE_ENV || "development";
    if (
        nodeEnv === "production" &&
        (!process.env.CORS_ORIGIN || process.env.CORS_ORIGIN.trim().length === 0)
    ) {
        warnings.push("CORS_ORIGIN is not set in production; cross-origin browser requests will be blocked");
    }

    if (errors.length > 0) {
        const err = new Error(`Invalid environment configuration: ${errors.join("; ")}`);
        err.code = "INVALID_ENV";
        throw err;
    }

    return { warnings };
};

const getEnvConfig = () => {
    const nodeEnv = process.env.NODE_ENV || "development";
    const port = parsePositiveInt(process.env.PORT, 5000) || 5000;
    const maxUploadMb = parsePositiveInt(process.env.MAX_UPLOAD_MB, 5) || 5;
    const apiRateLimitMax = parsePositiveInt(process.env.RATE_LIMIT_MAX, 200) || 200;
    const authRateLimitMax = parsePositiveInt(process.env.AUTH_RATE_LIMIT_MAX, 20) || 20;
    const reservationTtlMinutes = parsePositiveInt(process.env.RESERVATION_TTL_MINUTES, 30) || 30;

    return {
        nodeEnv,
        isProduction: nodeEnv === "production",
        port,
        mongoUri: process.env.MONGO_URI,
        jwtSecret: process.env.JWT_SECRET,
        jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
        bodyLimit: process.env.REQUEST_BODY_LIMIT || "1mb",
        maxUploadMb,
        apiRateLimitMax,
        authRateLimitMax,
        reservationTtlMinutes,
        corsOrigins: getAllowedCorsOrigins()
    };
};

module.exports = {
    validateEnv,
    getEnvConfig,
    getAllowedCorsOrigins,
    DEFAULT_DEV_ORIGINS
};
