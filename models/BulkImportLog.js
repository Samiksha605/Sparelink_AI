const mongoose = require("mongoose");

const importErrorSchema = new mongoose.Schema(
    {
        row: { type: Number, required: true },
        field: { type: String, default: "" },
        message: { type: String, required: true }
    },
    { _id: false }
);

const bulkImportLogSchema = new mongoose.Schema(
    {
        sellerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        fileName: {
            type: String,
            required: true,
            trim: true
        },

        format: {
            type: String,
            enum: ["csv", "xlsx"],
            required: true
        },

        mode: {
            type: String,
            enum: ["preview", "commit"],
            default: "preview"
        },

        totalRows: { type: Number, default: 0 },
        validRows: { type: Number, default: 0 },
        insertedCount: { type: Number, default: 0 },
        skippedCount: { type: Number, default: 0 },
        failedCount: { type: Number, default: 0 },
        rowErrors: {
            type: [importErrorSchema],
            default: []
        }
    },
    {
        timestamps: true
    }
);

const BulkImportLog = mongoose.model("BulkImportLog", bulkImportLogSchema);

module.exports = BulkImportLog;
