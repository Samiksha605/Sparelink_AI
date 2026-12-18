const SparePart = require("../models/SparePart");
const { parseStrictNonNegativeNumber, isPlainObject } = require("../utils/validation");
const { calculateDowntimeCost } = require("../services/downtimeService");
const {
    getAiStatus,
    identifyPartFromImage
} = require("../services/aiIntegrationService");
const { evaluateSensorCompatibility, extractSpecs } = require("../services/compatibilityService");

// POST /api/tools/downtime-calculator
const downtimeCalculator = (req, res) => {
    const body = req.body && typeof req.body === "object" ? req.body : {};

    let downtimeHours;
    if (body.downtimeHours !== undefined) {
        downtimeHours = parseStrictNonNegativeNumber(body.downtimeHours);
    } else if (body.downtimeMinutes !== undefined) {
        const minutes = parseStrictNonNegativeNumber(body.downtimeMinutes);
        downtimeHours = minutes !== null ? minutes / 60 : null;
    } else {
        return res.status(400).json({
            success: false,
            message: "Provide downtimeHours or downtimeMinutes"
        });
    }

    const hourlyProductionLoss = parseStrictNonNegativeNumber(body.hourlyProductionLoss);
    if (downtimeHours === null || hourlyProductionLoss === null) {
        return res.status(400).json({
            success: false,
            message: "downtimeHours (or downtimeMinutes) and hourlyProductionLoss must be non-negative numbers"
        });
    }

    const optionalFields = [
        "idleLaborCostPerHour",
        "slaPenaltyPerHour",
        "estimatedScrapCost",
        "standardLeadTimeHours",
        "spareLinkLeadTimeHours",
        "emergencyPremiumCost"
    ];
    const parsed = {};

    for (const field of optionalFields) {
        if (body[field] !== undefined && body[field] !== null && body[field] !== "") {
            const val = parseStrictNonNegativeNumber(body[field]);
            if (val === null) {
                return res.status(400).json({
                    success: false,
                    message: `${field} must be a non-negative number`
                });
            }
            parsed[field] = val;
        }
    }

    const result = calculateDowntimeCost({
        downtimeHours,
        hourlyProductionLoss,
        idleLaborCostPerHour: parsed.idleLaborCostPerHour ?? 0,
        slaPenaltyPerHour: parsed.slaPenaltyPerHour ?? 0,
        estimatedScrapCost: parsed.estimatedScrapCost ?? 0,
        standardLeadTimeHours: parsed.standardLeadTimeHours ?? null,
        spareLinkLeadTimeHours: parsed.spareLinkLeadTimeHours ?? null,
        emergencyPremiumCost: parsed.emergencyPremiumCost ?? 0
    });

    return res.status(200).json({
        success: true,
        ...result
    });
};

// GET /api/ai/status
const getAiIntegrationStatus = (req, res) => {
    return res.status(200).json({
        success: true,
        ai: getAiStatus()
    });
};

// POST /api/ai/identify
const identifyPart = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload an image file in field 'image'"
            });
        }

        const aiResult = await identifyPartFromImage({
            buffer: req.file.buffer,
            mimeType: req.file.mimetype,
            fileName: req.file.originalname
        });

        // Match real AI-extracted specs against active inventory if provided
        const extractedSpecs = isPlainObject(aiResult?.sensorSpecs)
            ? extractSpecs(aiResult.sensorSpecs)
            : {};

        let matches = [];
        if (Object.keys(extractedSpecs).length > 0 || aiResult?.partNumber) {
            const filter = { isActive: true, quantity: { $gt: 0 } };
            if (typeof aiResult.category === "string" && aiResult.category.trim()) {
                filter.category = aiResult.category.trim();
            }

            const candidates = await SparePart.find(filter)
                .populate("sellerId", "fullName")
                .populate("businessId", "businessName industrialArea location")
                .limit(100);

            matches = candidates
                .map((part) => {
                    const rawSensorSpecs = part.sensorSpecs && typeof part.sensorSpecs.toObject === "function"
                        ? part.sensorSpecs.toObject()
                        : (part.sensorSpecs || {});
                    const partSpecs = Object.values(rawSensorSpecs).some(Boolean)
                        ? rawSensorSpecs
                        : (part.specifications || {});
                    const compatibility = Object.keys(extractedSpecs).length > 0
                        ? evaluateSensorCompatibility(extractedSpecs, partSpecs)
                        : null;
                    const exactPartNumberMatch = Boolean(
                        aiResult.partNumber &&
                        part.partNumber.toLowerCase() === String(aiResult.partNumber).trim().toLowerCase()
                    );
                    return {
                        sparePart: part,
                        exactPartNumberMatch,
                        compatibility
                    };
                })
                .filter((m) => m.exactPartNumberMatch || (m.compatibility && m.compatibility.verdict !== "Incompatible"))
                .sort((a, b) => {
                    if (a.exactPartNumberMatch !== b.exactPartNumberMatch) {
                        return a.exactPartNumberMatch ? -1 : 1;
                    }
                    return (b.compatibility?.score || 0) - (a.compatibility?.score || 0);
                })
                .slice(0, 10);
        }

        return res.status(200).json({
            success: true,
            extraction: aiResult,
            matchCount: matches.length,
            matches
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    downtimeCalculator,
    getAiIntegrationStatus,
    identifyPart
};
