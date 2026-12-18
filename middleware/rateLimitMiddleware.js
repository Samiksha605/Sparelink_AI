const { rateLimit } = require("express-rate-limit");
const { getEnvConfig } = require("../config/env");

const createRateLimiter = ({ windowMs, max, message, skip }) => {
    return rateLimit({
        windowMs,
        max,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        skip,
        handler: (req, res) => {
            res.status(429).json({
                success: false,
                message
            });
        }
    });
};

const apiLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: () => getEnvConfig().apiRateLimitMax,
    message: "Too many requests. Please try again later.",
    skip: (req) => req.path === "/health"
});

const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: () => getEnvConfig().authRateLimitMax,
    message: "Too many authentication attempts. Please try again later."
});

module.exports = {
    createRateLimiter,
    apiLimiter,
    authLimiter
};
