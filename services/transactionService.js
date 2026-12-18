const mongoose = require("mongoose");

const isTransactionUnsupportedError = (error) => {
    if (!error) return false;
    const msg = String(error.message || "");
    return (
        error.code === 20 ||
        error.codeName === "IllegalOperation" ||
        msg.includes("Transaction numbers are only allowed on a replica set") ||
        msg.includes("transactions are not supported")
    );
};

/**
 * Runs work inside a MongoDB transaction when supported (replica set / Atlas).
 * Falls back cleanly to non-transactional execution on standalone MongoDB instances,
 * where callers still rely on conditional atomic findOneAndUpdate guards.
 */
const runWithTransaction = async (workFn) => {
    let session = null;

    try {
        session = await mongoose.startSession();
    } catch {
        return { result: await workFn(null), transactionMode: "atomic_fallback" };
    }

    try {
        let result;
        await session.withTransaction(async () => {
            result = await workFn(session);
        });
        return { result, transactionMode: "transaction" };
    } catch (error) {
        if (isTransactionUnsupportedError(error)) {
            await session.endSession();
            session = null;
            return { result: await workFn(null), transactionMode: "atomic_fallback" };
        }
        throw error;
    } finally {
        if (session) {
            await session.endSession();
        }
    }
};

module.exports = {
    runWithTransaction,
    isTransactionUnsupportedError
};
