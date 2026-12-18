const multer = require("multer");

const formatDuplicateKeyMessage = (err) => {
    const keyFields = err.keyPattern ? Object.keys(err.keyPattern) : [];
    if (keyFields.includes("email")) {
        return "An account with this email already exists";
    }
    if (keyFields.includes("partNumber") && keyFields.includes("sellerId")) {
        return "You have already listed this part number";
    }
    if (keyFields.length > 0) {
        return `Duplicate value for field: ${keyFields.join(", ")}`;
    }
    return "A record with the provided unique value already exists";
};

const notFound = (req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`
    });
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    // Malformed JSON payload
    if (err.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400 && "body" in err)) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON payload"
        });
    }

    // Body exceeds configured limit
    if (err.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "Request body is too large"
        });
    }

    // Multer upload errors
    if (err instanceof multer.MulterError) {
        const statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        const message = err.code === "LIMIT_FILE_SIZE"
            ? "Uploaded file exceeds the maximum allowed size"
            : err.message || "File upload error";

        return res.status(statusCode).json({
            success: false,
            message
        });
    }

    // Mongoose CastError (invalid ObjectId, etc.)
    if (err.name === "CastError") {
        return res.status(400).json({
            success: false,
            message: `Invalid ${err.path || "identifier"} format`
        });
    }

    // Mongoose ValidationError
    if (err.name === "ValidationError") {
        const errors = Object.values(err.errors || {}).map((item) => item.message);
        return res.status(400).json({
            success: false,
            message: errors[0] || "Validation failed",
            errors
        });
    }

    // MongoDB duplicate key error
    if (err.code === 11000) {
        return res.status(409).json({
            success: false,
            message: formatDuplicateKeyMessage(err)
        });
    }

    // JWT errors
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }

    // Explicit HTTP errors (e.g., CORS rejection or upload validation)
    if (Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message
        });
    }

    // Unexpected server errors
    if (process.env.NODE_ENV === "production") {
        console.error("Unhandled error:", err.message);
    } else {
        console.error("Unhandled error:", err);
    }

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
};

module.exports = {
    notFound,
    errorHandler
};
