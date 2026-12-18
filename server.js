require("dotenv").config();

const http = require("http");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const { validateEnv, getEnvConfig, getAllowedCorsOrigins } = require("./config/env");
const connectDB = require("./config/db");
const app = require("./app");
const User = require("./models/User");
const Business = require("./models/Business");
const { setIO } = require("./services/notificationService");
const { expireStaleReservations } = require("./controllers/reservationOrderController");
const { isValidObjectId } = require("./utils/validation");

let server;
let io;
let expiryTimer;

const setupSocketIO = (httpServer) => {
    const allowedOrigins = getAllowedCorsOrigins();
    const allowWildcard = allowedOrigins.includes("*");

    io = new Server(httpServer, {
        cors: {
            origin: allowWildcard ? "*" : allowedOrigins,
            credentials: !allowWildcard,
            methods: ["GET", "POST"]
        }
    });

    // Authenticate Socket.IO connections with JWT
    io.use(async (socket, next) => {
        try {
            const authHeader = socket.handshake.headers?.authorization || "";
            const rawToken =
                socket.handshake.auth?.token ||
                (authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "");

            if (!rawToken) {
                return next(new Error("Authentication token required"));
            }

            const decoded = jwt.verify(rawToken, process.env.JWT_SECRET, {
                algorithms: ["HS256"]
            });

            if (!decoded || !isValidObjectId(decoded.userId)) {
                return next(new Error("Invalid authentication token"));
            }

            const user = await User.findById(decoded.userId)
                .select("_id role businessId isActive");

            if (!user || user.isActive === false) {
                return next(new Error("Account unavailable"));
            }

            socket.user = {
                userId: user._id.toString(),
                role: user.role,
                businessId: user.businessId ? user.businessId.toString() : null
            };
            return next();
        } catch {
            return next(new Error("Invalid or expired token"));
        }
    });

    io.on("connection", async (socket) => {
        socket.join(`user:${socket.user.userId}`);
        socket.join(`role:${socket.user.role}`);

        if (socket.user.businessId) {
            try {
                const business = await Business.findById(socket.user.businessId)
                    .select("industrialArea");
                if (business?.industrialArea) {
                    socket.join(`area:${business.industrialArea}`);
                }
            } catch {
                // Ignore non-fatal room join error
            }
        }

        socket.emit("connected", {
            userId: socket.user.userId,
            role: socket.user.role
        });
    });

    setIO(io);
    return io;
};

const shutdown = async (signal) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);

    if (expiryTimer) {
        clearInterval(expiryTimer);
    }

    const closeServer = () =>
        new Promise((resolve) => {
            if (io) {
                io.close(() => {
                    if (!server) return resolve();
                    return server.close(() => resolve());
                });
                return;
            }
            if (!server) {
                return resolve();
            }
            return server.close(() => resolve());
        });

    try {
        await closeServer();
        if (mongoose.connection.readyState !== 0) {
            await mongoose.connection.close();
        }
        process.exit(0);
    } catch (error) {
        console.error("Error during graceful shutdown:", error.message);
        process.exit(1);
    }
};

const startServer = async () => {
    try {
        const { warnings } = validateEnv();
        for (const warning of warnings) {
            console.warn("Config warning:", warning);
        }

        const { port } = getEnvConfig();
        await connectDB();

        server = http.createServer(app);
        setupSocketIO(server);

        // Background reservation expiry sweep every 60 seconds
        expiryTimer = setInterval(() => {
            expireStaleReservations().catch((err) => {
                console.error("Reservation expiry sweep error:", err.message);
            });
        }, 60 * 1000);
        if (typeof expiryTimer.unref === "function") {
            expiryTimer.unref();
        }

        server.listen(port, () => {
            console.log(`SpareLink server running on port ${port}`);
        });

        process.on("SIGINT", () => shutdown("SIGINT"));
        process.on("SIGTERM", () => shutdown("SIGTERM"));
        process.on("unhandledRejection", (reason) => {
            console.error("Unhandled promise rejection:", reason instanceof Error ? reason.message : reason);
        });
    } catch (error) {
        console.error("Startup failed:", error.message);
        process.exit(1);
    }
};

if (require.main === module) {
    startServer();
}

module.exports = { startServer, setupSocketIO };
