const path = require("path");
const SparePart = require("../models/SparePart");
const BulkImportLog = require("../models/BulkImportLog");
const { getAreaHubCoordinates } = require("../config/constants");
const { buildGeoPoint } = require("../services/locationService");
const {
    parseCsvBuffer,
    parseXlsxBuffer,
    validateAndNormalizeRows,
    generateCsvTemplate,
    generateXlsxTemplate
} = require("../services/bulkImportService");

// GET /api/parts/bulk-template?format=csv|xlsx
const downloadImportTemplate = async (req, res, next) => {
    try {
        const format = (req.query.format || "csv").toString().toLowerCase();

        if (format === "xlsx") {
            const buffer = await generateXlsxTemplate();
            res.setHeader(
                "Content-Type",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            );
            res.setHeader(
                "Content-Disposition",
                'attachment; filename="sparelink-inventory-template.xlsx"'
            );
            return res.send(buffer);
        }

        const csv = generateCsvTemplate();
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            'attachment; filename="sparelink-inventory-template.csv"'
        );
        return res.send(csv);
    } catch (error) {
        return next(error);
    }
};

// POST /api/parts/bulk-upload?mode=preview|commit
const bulkUploadInventory = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload a CSV (.csv) or Excel (.xlsx) file in field 'file'"
            });
        }

        const modeRaw = (req.query.mode || req.body?.mode || "preview").toString().toLowerCase();
        if (modeRaw !== "preview" && modeRaw !== "commit") {
            return res.status(400).json({
                success: false,
                message: "mode must be 'preview' or 'commit'"
            });
        }

        const ext = path.extname(req.file.originalname || "").toLowerCase();
        const format = ext === ".xlsx" ? "xlsx" : "csv";

        let rawRows;
        try {
            rawRows = format === "xlsx"
                ? await parseXlsxBuffer(req.file.buffer)
                : parseCsvBuffer(req.file.buffer);
        } catch {
            return res.status(400).json({
                success: false,
                message: `Failed to parse uploaded ${format.toUpperCase()} file`
            });
        }

        if (rawRows.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Uploaded file contains no data rows"
            });
        }

        if (rawRows.length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Maximum 1000 rows are allowed per bulk import"
            });
        }

        const existingParts = await SparePart.find({ sellerId: req.user.userId })
            .select("partNumber");
        const existingSet = new Set(
            existingParts.map((p) => String(p.partNumber || "").trim().toLowerCase())
        );

        const report = validateAndNormalizeRows(rawRows, existingSet);
        let insertedCount = 0;
        let skippedCount = report.duplicateRows.length;
        const runtimeErrors = [...report.errors];

        if (modeRaw === "commit" && report.validRows.length > 0) {
            const docs = report.validRows.map((entry) => {
                const hubCoords = entry.data.industrialArea
                    ? getAreaHubCoordinates(entry.data.industrialArea)
                    : null;
                return {
                    ...entry.data,
                    sellerId: req.user.userId,
                    businessId: req.user.businessId || null,
                    geoLocation: hubCoords ? buildGeoPoint(hubCoords) : undefined,
                    specifications: entry.data.sensorSpecs || {}
                };
            });

            try {
                const inserted = await SparePart.insertMany(docs, { ordered: false });
                insertedCount = inserted.length;
            } catch (insertErr) {
                if (Array.isArray(insertErr.insertedDocs)) {
                    insertedCount = insertErr.insertedDocs.length;
                }
                const writeErrors = Array.isArray(insertErr.writeErrors)
                    ? insertErr.writeErrors
                    : [];
                for (const we of writeErrors) {
                    const rowMeta = report.validRows[we.index];
                    skippedCount += 1;
                    runtimeErrors.push({
                        row: rowMeta ? rowMeta.row : we.index + 2,
                        field: "partNumber",
                        message: we.code === 11000
                            ? "Duplicate partNumber already exists"
                            : (we.errmsg || "Insert failed")
                    });
                }
                if (writeErrors.length === 0 && insertedCount === 0) {
                    throw insertErr;
                }
            }
        }

        const log = await BulkImportLog.create({
            sellerId: req.user.userId,
            fileName: path.basename(req.file.originalname || `import.${format}`),
            format,
            mode: modeRaw,
            totalRows: report.totalRows,
            validRows: report.validRows.length,
            insertedCount,
            skippedCount,
            failedCount: report.invalidRows.length,
            rowErrors: runtimeErrors.slice(0, 500)
        });

        return res.status(modeRaw === "commit" ? 201 : 200).json({
            success: true,
            mode: modeRaw,
            format,
            importLogId: log._id,
            summary: {
                totalRows: report.totalRows,
                validRows: report.validRows.length,
                invalidRows: report.invalidRows.length,
                duplicateRows: report.duplicateRows.length,
                insertedCount,
                skippedCount
            },
            preview: modeRaw === "preview"
                ? report.validRows.slice(0, 50).map((r) => ({ row: r.row, ...r.data }))
                : undefined,
            errors: runtimeErrors
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/parts/bulk-history
const getImportHistory = async (req, res, next) => {
    try {
        const logs = await BulkImportLog.find({ sellerId: req.user.userId })
            .sort({ createdAt: -1 })
            .limit(25);

        return res.status(200).json({
            success: true,
            count: logs.length,
            logs
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    downloadImportTemplate,
    bulkUploadInventory,
    getImportHistory
};
