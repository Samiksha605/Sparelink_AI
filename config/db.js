const mongoose = require("mongoose");

let listenersAttached = false;

const connectDB = async () => {
    try {
        if (!process.env.MONGO_URI || process.env.MONGO_URI.trim().length === 0) {
            throw new Error("MONGO_URI is not configured");
        }

        if (!listenersAttached) {
            mongoose.connection.on("error", (err) => {
                console.error("MongoDB runtime error:", err.message);
            });

            mongoose.connection.on("disconnected", () => {
                console.warn("MongoDB disconnected");
            });

            listenersAttached = true;
        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB Connected Successfully!");
        console.log("Database:", mongoose.connection.name);

        return mongoose.connection;

    } catch (error) {
        console.error("MongoDB Connection Failed:", error.message);
        process.exit(1);
    }
};

module.exports = connectDB;