const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");

const { getEnvConfig, getAllowedCorsOrigins } = require("./config/env");
const { apiLimiter } = require("./middleware/rateLimitMiddleware");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { UPLOADS_ROOT } = require("./middleware/uploadMiddleware");
const { getAiStatus } = require("./services/aiIntegrationService");

const authRoutes = require("./routes/authRoutes");
const businessRoutes = require("./routes/businessRoutes");
const sparePartRoutes = require("./routes/sparePartRoutes");
const sosRoutes = require("./routes/sosRoutes");
const reservationRoutes = require("./routes/reservationRoutes");
const orderRoutes = require("./routes/orderRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const utilityRoutes = require("./routes/utilityRoutes");

const app = express();
// Render terminates TLS at its reverse proxy. Rate-limit by client IP.
if (process.env.RENDER === "true") app.set("trust proxy", 1);
const env = getEnvConfig();

// Security headers
app.disable("x-powered-by");
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                "worker-src": ["'self'", "blob:"],
                "script-src": ["'self'", "'wasm-unsafe-eval'", "https://cdn.jsdelivr.net"],
                "connect-src": ["'self'", "blob:", "https://cdn.jsdelivr.net", "https://tessdata.projectnaptha.com"],
                "img-src": ["'self'", "data:", "blob:", "https:"],
                "upgrade-insecure-requests": null
            }
        },
        crossOriginResourcePolicy: { policy: "cross-origin" }
    })
);

// Configurable CORS (never reflect wildcard with credentials)
app.use(
    cors((req, callback) => {
        const origin = req.header("Origin");

        // Allow non-browser requests with no Origin header
        if (!origin) {
            return callback(null, { origin: true });
        }

        const allowedOrigins = getAllowedCorsOrigins();
        if (allowedOrigins.includes(origin)) {
            return callback(null, {
                origin: true,
                credentials: true,
                methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                allowedHeaders: ["Content-Type", "Authorization"]
            });
        }

        if (allowedOrigins.includes("*")) {
            return callback(null, {
                origin: "*",
                credentials: false,
                methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                allowedHeaders: ["Content-Type", "Authorization"]
            });
        }

        const corsError = new Error("Origin not allowed by CORS");
        corsError.statusCode = 403;
        return callback(corsError);
    })
);

// Request body limits
app.use(express.json({ limit: env.bodyLimit }));
app.use(express.urlencoded({ extended: false, limit: env.bodyLimit }));

// Static uploaded files with hardened headers
app.use(
    "/uploads",
    express.static(UPLOADS_ROOT, {
        dotfiles: "deny",
        index: false,
        setHeaders: (res) => {
            res.setHeader("X-Content-Type-Options", "nosniff");
        }
    })
);

// General API rate limiter (skips /api/health)
app.use("/api", apiLimiter);

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/businesses", businessRoutes);
app.use("/api/parts", sparePartRoutes);
app.use("/api/sos", sosRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api", utilityRoutes);

// Serve only compiled marketplace assets, never repository files.
app.use(express.static(require("path").join(__dirname, "frontend", "dist")));

// Home route
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Welcome to SpareLink API",
        status: "Server is running"
    });
});

// Health check (reports DB and AI config state without exposing secrets)
const DB_STATES = Object.freeze({
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting"
});

app.get("/api/health", (req, res) => {
    const ai = getAiStatus();
    res.json({
        success: true,
        message: "SpareLink backend is healthy",
        database: DB_STATES[mongoose.connection.readyState] || "unknown",
        aiService: ai.status,
        uptimeSeconds: Math.round(process.uptime())
    });
});

// Global 404 & error handlers
app.use(notFound);
app.use(errorHandler);

module.exports = app;
