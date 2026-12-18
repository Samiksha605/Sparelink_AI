const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { isValidObjectId } = require("../utils/validation");

const protect = async (req, res, next) => {
    try {
        let token;

        // Check whether authorization header exists
        if (
            req.headers.authorization &&
            req.headers.authorization.startsWith("Bearer ")
        ) {
            token = req.headers.authorization.slice(7).trim();
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Not authorized. Please log in."
            });
        }

        // Verify token with pinned signing algorithm
        const decoded = jwt.verify(token, process.env.JWT_SECRET, {
            algorithms: ["HS256"]
        });

        if (!decoded || !isValidObjectId(decoded.userId)) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired token"
            });
        }

        // Verify user still exists and is active; use authoritative DB role & businessId
        const user = await User.findById(decoded.userId)
            .select("_id role businessId isActive");

        if (!user || user.isActive === false) {
            return res.status(401).json({
                success: false,
                message: "Not authorized. Account is unavailable."
            });
        }

        req.user = {
            userId: user._id.toString(),
            role: user.role,
            businessId: user.businessId ? user.businessId.toString() : null
        };

        return next();

    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError" ||
            error.name === "NotBeforeError"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired token"
            });
        }

        return next(error);
    }
};

const authorize = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Not authorized. Please log in."
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission to perform this action"
            });
        }

        return next();
    };
};

module.exports = { protect, authorize };