const SosRequest = require("../models/SosRequest");
const SupplierResponse = require("../models/SupplierResponse");
const SparePart = require("../models/SparePart");
const Business = require("../models/Business");
const User = require("../models/User");
const Reservation = require("../models/Reservation");
const { getEnvConfig } = require("../config/env");
const {
    PART_CATEGORIES,
    SOS_URGENCY_LEVELS,
    SOS_STATUSES,
    INDUSTRIAL_AREA_NAMES,
    normalizeIndustrialArea,
    getAreaHubCoordinates
} = require("../config/constants");
const {
    isValidObjectId,
    isNonEmptyString,
    parseStrictNonNegativeNumber,
    parseStrictNonNegativeInteger,
    isPlainObject,
    hasUnsafeMongoKeys
} = require("../utils/validation");
const { buildGeoPoint } = require("../services/locationService");
const { evaluateSensorCompatibility } = require("../services/compatibilityService");
const {
    createAndEmitNotification,
    notifyMultipleUsers,
    emitToRoom
} = require("../services/notificationService");
const { runWithTransaction } = require("../services/transactionService");

const parsePositiveInt = (val) => {
    const parsed = parseStrictNonNegativeInteger(val);
    return parsed !== null && parsed >= 1 ? parsed : null;
};

// POST /api/sos (Buyer / Factory creates emergency procurement request)
const createSosRequest = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const {
            title,
            description,
            partName,
            brand,
            partNumber,
            category,
            quantityNeeded,
            requiredSpecs,
            industrialArea,
            targetAreas,
            urgency,
            downtimeCostPerHour,
            expiresInHours
        } = body;

        if (
            !isNonEmptyString(title) ||
            !isNonEmptyString(partName) ||
            !isNonEmptyString(category) ||
            !isNonEmptyString(industrialArea) ||
            quantityNeeded === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "title, partName, category, industrialArea, and quantityNeeded are required"
            });
        }

        if (!PART_CATEGORIES.includes(category.trim())) {
            return res.status(400).json({
                success: false,
                message: `category must be one of: ${PART_CATEGORIES.join(", ")}`
            });
        }

        const qty = parsePositiveInt(quantityNeeded);
        if (qty === null) {
            return res.status(400).json({
                success: false,
                message: "quantityNeeded must be a positive integer"
            });
        }

        const normalizedArea = normalizeIndustrialArea(industrialArea);
        if (!normalizedArea) {
            return res.status(400).json({
                success: false,
                message: `industrialArea must be one of: ${INDUSTRIAL_AREA_NAMES.join(", ")}`
            });
        }

        let normalizedTargets = [...INDUSTRIAL_AREA_NAMES];
        if (Array.isArray(targetAreas) && targetAreas.length > 0) {
            normalizedTargets = [];
            for (const area of targetAreas) {
                const norm = normalizeIndustrialArea(area);
                if (!norm) {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid targetArea: ${area}`
                    });
                }
                if (!normalizedTargets.includes(norm)) {
                    normalizedTargets.push(norm);
                }
            }
        }

        const chosenUrgency = isNonEmptyString(urgency) ? urgency.trim() : "High";
        if (!SOS_URGENCY_LEVELS.includes(chosenUrgency)) {
            return res.status(400).json({
                success: false,
                message: `urgency must be one of: ${SOS_URGENCY_LEVELS.join(", ")}`
            });
        }

        let downtimeCost = 0;
        if (downtimeCostPerHour !== undefined && downtimeCostPerHour !== "") {
            const parsedCost = parseStrictNonNegativeNumber(downtimeCostPerHour);
            if (parsedCost === null) {
                return res.status(400).json({
                    success: false,
                    message: "downtimeCostPerHour must be a non-negative number"
                });
            }
            downtimeCost = parsedCost;
        }

        let validSpecs = {};
        if (requiredSpecs !== undefined) {
            if (!isPlainObject(requiredSpecs) || hasUnsafeMongoKeys(requiredSpecs)) {
                return res.status(400).json({
                    success: false,
                    message: "requiredSpecs must be a valid object without unsafe keys"
                });
            }
            validSpecs = requiredSpecs;
        }

        const hours = expiresInHours !== undefined ? parsePositiveInt(expiresInHours) : 24;
        if (hours === null || hours > 168) {
            return res.status(400).json({
                success: false,
                message: "expiresInHours must be an integer between 1 and 168"
            });
        }

        const sosRequest = await SosRequest.create({
            buyerId: req.user.userId,
            businessId: req.user.businessId || null,
            title: title.trim(),
            description: isNonEmptyString(description) ? description.trim() : "",
            partName: partName.trim(),
            brand: isNonEmptyString(brand) ? brand.trim() : "",
            partNumber: isNonEmptyString(partNumber) ? partNumber.trim() : "",
            category: category.trim(),
            quantityNeeded: qty,
            requiredSpecs: validSpecs,
            industrialArea: normalizedArea,
            targetAreas: normalizedTargets,
            location: buildGeoPoint(getAreaHubCoordinates(normalizedArea)),
            urgency: chosenUrgency,
            downtimeCostPerHour: downtimeCost,
            expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000)
        });

        // Notify suppliers in target MIDC areas
        const supplierBusinesses = await Business.find({
            businessType: "Supplier",
            industrialArea: { $in: normalizedTargets },
            isActive: true,
            ownerId: { $ne: null }
        }).select("ownerId");

        const targetSellerIds = supplierBusinesses.map((b) => b.ownerId);
        if (targetSellerIds.length === 0) {
            const sellers = await User.find({ role: "Seller", isActive: true }).select("_id").limit(100);
            targetSellerIds.push(...sellers.map((s) => s._id));
        }

        await notifyMultipleUsers(targetSellerIds, {
            type: "SOS_CREATED",
            title: `Emergency SOS (${chosenUrgency}): ${sosRequest.partName}`,
            message: `${qty} unit(s) needed in ${normalizedArea}`,
            data: { sosRequestId: sosRequest._id, industrialArea: normalizedArea, urgency: chosenUrgency }
        });

        for (const area of normalizedTargets) {
            emitToRoom(`area:${area}`, "sos:created", {
                sosRequestId: sosRequest._id,
                title: sosRequest.title,
                partName: sosRequest.partName,
                industrialArea: normalizedArea,
                urgency: chosenUrgency
            });
        }

        return res.status(201).json({
            success: true,
            message: "Emergency SOS request created successfully",
            sosRequest
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/sos
const listSosRequests = async (req, res, next) => {
    try {
        const filter = {};

        if (req.user.role === "Buyer") {
            filter.buyerId = req.user.userId;
        } else {
            filter.status = { $in: ["Open", "Responded"] };
        }

        if (isNonEmptyString(req.query.status)) {
            const st = req.query.status.trim();
            if (!SOS_STATUSES.includes(st)) {
                return res.status(400).json({
                    success: false,
                    message: `status must be one of: ${SOS_STATUSES.join(", ")}`
                });
            }
            filter.status = st;
        }

        if (isNonEmptyString(req.query.industrialArea)) {
            const area = normalizeIndustrialArea(req.query.industrialArea);
            if (!area) {
                return res.status(400).json({
                    success: false,
                    message: `industrialArea must be one of: ${INDUSTRIAL_AREA_NAMES.join(", ")}`
                });
            }
            if (req.user.role === "Seller") {
                filter.$or = [{ industrialArea: area }, { targetAreas: area }];
            } else {
                filter.industrialArea = area;
            }
        }

        if (isNonEmptyString(req.query.urgency) && SOS_URGENCY_LEVELS.includes(req.query.urgency.trim())) {
            filter.urgency = req.query.urgency.trim();
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
        const skip = (page - 1) * limit;

        const [requests, total] = await Promise.all([
            SosRequest.find(filter)
                .populate("businessId", "businessName industrialArea")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            SosRequest.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            count: requests.length,
            total,
            page,
            totalPages: Math.ceil(total / limit) || 1,
            sosRequests: requests
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/sos/:id
const getSosById = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid SOS request ID" });
        }

        const sosRequest = await SosRequest.findById(req.params.id)
            .populate("buyerId", "fullName")
            .populate("businessId", "businessName industrialArea address");

        if (!sosRequest) {
            return res.status(404).json({ success: false, message: "SOS request not found" });
        }

        const isOwner = Boolean(
            sosRequest.buyerId &&
            (sosRequest.buyerId._id
                ? sosRequest.buyerId._id.toString() === req.user.userId
                : sosRequest.buyerId.toString() === req.user.userId)
        );

        if (req.user.role === "Buyer" && !isOwner) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view this SOS request"
            });
        }

        // Buyers see all responses; suppliers see only their own response
        const responseFilter = isOwner
            ? { sosRequestId: sosRequest._id }
            : { sosRequestId: sosRequest._id, supplierId: req.user.userId };

        const responses = await SupplierResponse.find(responseFilter)
            .populate("supplierId", "fullName")
            .populate("businessId", "businessName industrialArea location")
            .populate("sparePartId", "name brand partNumber price quantity reservedQuantity verificationStatus stockVerifiedAt")
            .sort({ physicalStockConfirmed: -1, estimatedEtaMinutes: 1, quotedPrice: 1 });

        return res.status(200).json({
            success: true,
            sosRequest,
            responses
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/sos/:id/cancel
const cancelSosRequest = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid SOS request ID" });
        }

        const sosRequest = await SosRequest.findOneAndUpdate(
            {
                _id: req.params.id,
                buyerId: req.user.userId,
                status: { $in: ["Open", "Responded"] }
            },
            {
                $set: { status: "Cancelled", cancelledAt: new Date() }
            },
            { returnDocument: "after" }
        );

        if (!sosRequest) {
            return res.status(404).json({
                success: false,
                message: "Active SOS request not found in your account"
            });
        }

        return res.status(200).json({
            success: true,
            message: "SOS request cancelled",
            sosRequest
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/sos/:id/responses (Supplier responds; multiple suppliers allowed)
const respondToSos = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid SOS request ID" });
        }

        const sosRequest = await SosRequest.findById(req.params.id);
        if (!sosRequest) {
            return res.status(404).json({ success: false, message: "SOS request not found" });
        }

        if (!["Open", "Responded"].includes(sosRequest.status)) {
            return res.status(409).json({
                success: false,
                message: `Cannot respond to SOS request in status '${sosRequest.status}'`
            });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const {
            sparePartId,
            quotedPrice,
            availableQuantity,
            estimatedEtaMinutes,
            physicalStockConfirmed,
            notes
        } = body;

        const price = parseStrictNonNegativeNumber(quotedPrice);
        const qty = parsePositiveInt(availableQuantity);
        const eta = parsePositiveInt(estimatedEtaMinutes);

        if (price === null || qty === null || eta === null) {
            return res.status(400).json({
                success: false,
                message: "quotedPrice (>= 0), availableQuantity (int >= 1), and estimatedEtaMinutes (int >= 1) are required"
            });
        }

        let linkedPart = null;
        let compatibility = null;
        if (sparePartId !== undefined && sparePartId !== null && sparePartId !== "") {
            if (!isValidObjectId(sparePartId)) {
                return res.status(400).json({ success: false, message: "Invalid sparePartId format" });
            }
            linkedPart = await SparePart.findOne({
                _id: sparePartId,
                sellerId: req.user.userId,
                isActive: true
            });
            if (!linkedPart) {
                return res.status(404).json({
                    success: false,
                    message: "Spare part not found in your active inventory"
                });
            }

            if (sosRequest.requiredSpecs && Object.keys(sosRequest.requiredSpecs).length > 0) {
                const rawSensorSpecs = linkedPart.sensorSpecs && typeof linkedPart.sensorSpecs.toObject === "function"
                    ? linkedPart.sensorSpecs.toObject()
                    : (linkedPart.sensorSpecs || {});
                const partSpecs = Object.values(rawSensorSpecs).some(Boolean)
                    ? rawSensorSpecs
                    : (linkedPart.specifications || {});
                compatibility = evaluateSensorCompatibility(sosRequest.requiredSpecs, partSpecs);
            }
        }

        const stockConfirmed = physicalStockConfirmed === true;

        const existingResponse = await SupplierResponse.findOne({
            sosRequestId: sosRequest._id,
            supplierId: req.user.userId
        });

        let response;
        let isNew = false;

        if (existingResponse) {
            response = await SupplierResponse.findOneAndUpdate(
                { _id: existingResponse._id },
                {
                    $set: {
                        sparePartId: linkedPart ? linkedPart._id : null,
                        quotedPrice: price,
                        availableQuantity: qty,
                        estimatedEtaMinutes: eta,
                        physicalStockConfirmed: stockConfirmed,
                        stockConfirmedAt: stockConfirmed ? new Date() : null,
                        stockConfirmedBy: stockConfirmed ? req.user.userId : null,
                        compatibility,
                        notes: isNonEmptyString(notes) ? notes.trim() : "",
                        status: "Pending"
                    }
                },
                { returnDocument: "after", runValidators: true }
            );
        } else {
            isNew = true;
            response = await SupplierResponse.create({
                sosRequestId: sosRequest._id,
                supplierId: req.user.userId,
                businessId: req.user.businessId || null,
                sparePartId: linkedPart ? linkedPart._id : null,
                quotedPrice: price,
                availableQuantity: qty,
                estimatedEtaMinutes: eta,
                physicalStockConfirmed: stockConfirmed,
                stockConfirmedAt: stockConfirmed ? new Date() : null,
                stockConfirmedBy: stockConfirmed ? req.user.userId : null,
                compatibility,
                notes: isNonEmptyString(notes) ? notes.trim() : ""
            });
        }

        const responseCount = await SupplierResponse.countDocuments({
            sosRequestId: sosRequest._id,
            status: { $ne: "Withdrawn" }
        });

        await SosRequest.findByIdAndUpdate(sosRequest._id, {
            $set: { status: "Responded", responseCount }
        });

        await createAndEmitNotification({
            recipientId: sosRequest.buyerId,
            type: "SOS_RESPONSE",
            title: isNew ? "New supplier response to your SOS" : "Supplier updated their SOS response",
            message: `${sosRequest.partName}: quote ${price}, ETA ${eta} min${stockConfirmed ? " (physical stock confirmed)" : ""}`,
            data: {
                sosRequestId: sosRequest._id,
                responseId: response._id,
                physicalStockConfirmed: stockConfirmed
            }
        });

        return res.status(isNew ? 201 : 200).json({
            success: true,
            message: isNew ? "SOS response submitted successfully" : "SOS response updated successfully",
            response
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/sos/:id/responses/:responseId/confirm-stock
const confirmResponseStock = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id) || !isValidObjectId(req.params.responseId)) {
            return res.status(400).json({ success: false, message: "Invalid ID format" });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const updates = {
            physicalStockConfirmed: true,
            stockConfirmedAt: new Date(),
            stockConfirmedBy: req.user.userId
        };

        if (body.availableQuantity !== undefined) {
            const qty = parsePositiveInt(body.availableQuantity);
            if (qty === null) {
                return res.status(400).json({
                    success: false,
                    message: "availableQuantity must be a positive integer"
                });
            }
            updates.availableQuantity = qty;
        }

        const response = await SupplierResponse.findOneAndUpdate(
            {
                _id: req.params.responseId,
                sosRequestId: req.params.id,
                supplierId: req.user.userId
            },
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        );

        if (!response) {
            return res.status(404).json({
                success: false,
                message: "Supplier response not found in your account"
            });
        }

        const sosRequest = await SosRequest.findById(req.params.id).select("buyerId partName");
        if (sosRequest) {
            await createAndEmitNotification({
                recipientId: sosRequest.buyerId,
                type: "SOS_STOCK_CONFIRMED",
                title: "Physical stock confirmed",
                message: `Supplier confirmed ${response.availableQuantity} unit(s) physically in stock for ${sosRequest.partName}`,
                data: { sosRequestId: sosRequest._id, responseId: response._id }
            });
        }

        return res.status(200).json({
            success: true,
            message: "Physical stock confirmed successfully",
            response
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/sos/:id/responses/:responseId/accept (Buyer accepts response & optionally reserves stock)
const acceptSosResponse = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id) || !isValidObjectId(req.params.responseId)) {
            return res.status(400).json({ success: false, message: "Invalid ID format" });
        }

        const { result, transactionMode } = await runWithTransaction(async (session) => {
            const opts = session ? { session } : {};

            const sosRequest = await SosRequest.findOne({
                _id: req.params.id,
                buyerId: req.user.userId
            }).session(session || null);

            if (!sosRequest) {
                return { status: 404, message: "SOS request not found in your account" };
            }

            if (!["Open", "Responded"].includes(sosRequest.status)) {
                return {
                    status: 409,
                    message: `SOS request cannot be accepted in status '${sosRequest.status}'`
                };
            }

            const chosenResponse = await SupplierResponse.findOne({
                _id: req.params.responseId,
                sosRequestId: sosRequest._id
            }).session(session || null);

            if (!chosenResponse) {
                return { status: 404, message: "Supplier response not found" };
            }

            let createdReservation = null;
            if (chosenResponse.sparePartId) {
                const reservedPart = await SparePart.findOneAndUpdate(
                    {
                        _id: chosenResponse.sparePartId,
                        isActive: true,
                        $expr: {
                            $gte: [
                                { $subtract: ["$quantity", { $ifNull: ["$reservedQuantity", 0] }] },
                                sosRequest.quantityNeeded
                            ]
                        }
                    },
                    { $inc: { reservedQuantity: sosRequest.quantityNeeded } },
                    { returnDocument: "after", ...opts }
                );

                if (!reservedPart) {
                    return {
                        status: 409,
                        message: "Insufficient available inventory to reserve for this accepted response"
                    };
                }

                const ttlMinutes = Math.min(1440, Math.max(1, getEnvConfig().reservationTtlMinutes));
                const [resDoc] = await Reservation.create(
                    [
                        {
                            buyerId: sosRequest.buyerId,
                            sellerId: chosenResponse.supplierId,
                            sparePartId: chosenResponse.sparePartId,
                            sosRequestId: sosRequest._id,
                            responseId: chosenResponse._id,
                            quantity: sosRequest.quantityNeeded,
                            unitPrice: chosenResponse.quotedPrice,
                            totalAmount: chosenResponse.quotedPrice * sosRequest.quantityNeeded,
                            expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
                            notes: `Auto-reserved from accepted SOS ${sosRequest._id}`
                        }
                    ],
                    opts
                );
                createdReservation = resDoc;
            }

            await SupplierResponse.findByIdAndUpdate(
                chosenResponse._id,
                { $set: { status: "Accepted" } },
                opts
            );
            await SupplierResponse.updateMany(
                { sosRequestId: sosRequest._id, _id: { $ne: chosenResponse._id }, status: "Pending" },
                { $set: { status: "Rejected" } },
                opts
            );

            const updatedSos = await SosRequest.findByIdAndUpdate(
                sosRequest._id,
                {
                    $set: {
                        status: "Fulfilled",
                        acceptedResponseId: chosenResponse._id,
                        fulfilledAt: new Date()
                    }
                },
                { returnDocument: "after", ...opts }
            );

            return {
                status: 200,
                sosRequest: updatedSos,
                acceptedResponse: chosenResponse,
                reservation: createdReservation
            };
        });

        if (result.status !== 200) {
            return res.status(result.status).json({
                success: false,
                message: result.message
            });
        }

        await createAndEmitNotification({
            recipientId: result.acceptedResponse.supplierId,
            type: "SOS_ACCEPTED",
            title: "Your SOS response was accepted!",
            message: `Buyer accepted your response for ${result.sosRequest.partName}`,
            data: {
                sosRequestId: result.sosRequest._id,
                responseId: result.acceptedResponse._id,
                reservationId: result.reservation ? result.reservation._id : null
            }
        });

        return res.status(200).json({
            success: true,
            message: "Supplier response accepted successfully",
            transactionMode,
            sosRequest: result.sosRequest,
            reservation: result.reservation
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createSosRequest,
    listSosRequests,
    getSosById,
    cancelSosRequest,
    respondToSos,
    confirmResponseStock,
    acceptSosResponse
};
