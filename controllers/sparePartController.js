const fs = require("fs");
const SparePart = require("../models/SparePart");
const Business = require("../models/Business");
const Reservation = require("../models/Reservation");
const {
    PART_CATEGORIES,
    PART_CONDITIONS,
    SENSOR_SPEC_KEYS,
    normalizeIndustrialArea,
    getAreaHubCoordinates
} = require("../config/constants");
const {
    isValidObjectId,
    isNonEmptyString,
    parseStrictNonNegativeNumber,
    parseStrictNonNegativeInteger,
    isPlainObject,
    hasUnsafeMongoKeys,
    sanitizeImagePath
} = require("../utils/validation");
const {
    parseCoordinatesInput,
    buildGeoPoint
} = require("../services/locationService");
const {
    extractSpecs,
    evaluateSensorCompatibility
} = require("../services/compatibilityService");

const ALLOWED_STRING_UPDATE_FIELDS = [
    "name",
    "brand",
    "partNumber",
    "category",
    "location"
];

const SORT_OPTIONS = Object.freeze({
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    price_asc: { price: 1, createdAt: -1 },
    price_desc: { price: -1, createdAt: -1 },
    quantity_desc: { quantity: -1, createdAt: -1 },
    name_asc: { name: 1 }
});

const VERDICT_RANK = Object.freeze({
    "Potential Match": 3,
    "Verification Required": 2,
    "Incompatible": 1
});

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const resolveAuthorizedBusinessId = async (requestedBusinessId, user) => {
    if (
        requestedBusinessId === undefined ||
        requestedBusinessId === null ||
        requestedBusinessId === ""
    ) {
        return { businessId: user.businessId || null };
    }

    if (!isValidObjectId(requestedBusinessId)) {
        return { status: 400, message: "Invalid businessId format" };
    }

    const business = await Business.findById(requestedBusinessId).select("_id ownerId");
    if (!business) {
        return { status: 404, message: "Business not found" };
    }

    const isOwner = business.ownerId && business.ownerId.toString() === user.userId;
    const isLinkedBusiness = user.businessId && user.businessId === business._id.toString();

    if (!isOwner && !isLinkedBusiness) {
        return {
            status: 403,
            message: "You are not authorized to list spare parts under this business"
        };
    }

    return { businessId: business._id };
};

const parseSensorSpecsInput = (input) => {
    if (input === undefined) {
        return { valid: true, value: undefined };
    }
    if (!isPlainObject(input) || hasUnsafeMongoKeys(input)) {
        return { valid: false, message: "sensorSpecs must be a valid object without unsafe keys" };
    }
    return { valid: true, value: extractSpecs(input) };
};

// POST /api/parts
const addSparePart = async (req, res, next) => {
    try {
        if (req.user.role !== "Seller") {
            return res.status(403).json({
                success: false,
                message: "Only sellers can add spare parts"
            });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const {
            name,
            brand,
            partNumber,
            category,
            price,
            quantity,
            businessId,
            location,
            industrialArea,
            coordinates,
            image,
            specifications,
            sensorSpecs,
            description,
            unit,
            condition,
            lowStockThreshold
        } = body;

        if (
            !isNonEmptyString(name) ||
            !isNonEmptyString(brand) ||
            !isNonEmptyString(partNumber) ||
            !isNonEmptyString(category) ||
            !isNonEmptyString(location) ||
            price === undefined ||
            quantity === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required spare part details"
            });
        }

        const parsedPrice = parseStrictNonNegativeNumber(price);
        const parsedQuantity = parseStrictNonNegativeInteger(quantity);

        if (parsedPrice === null || parsedQuantity === null) {
            return res.status(400).json({
                success: false,
                message: "Price must be non-negative and quantity must be a non-negative integer"
            });
        }

        if (condition !== undefined && (!isNonEmptyString(condition) || !PART_CONDITIONS.includes(condition.trim()))) {
            return res.status(400).json({
                success: false,
                message: `condition must be one of: ${PART_CONDITIONS.join(", ")}`
            });
        }

        let parsedThreshold = 5;
        if (lowStockThreshold !== undefined) {
            parsedThreshold = parseStrictNonNegativeInteger(lowStockThreshold);
            if (parsedThreshold === null) {
                return res.status(400).json({
                    success: false,
                    message: "lowStockThreshold must be a non-negative integer"
                });
            }
        }

        const imageCheck = sanitizeImagePath(image);
        if (!imageCheck.valid) {
            return res.status(400).json({
                success: false,
                message: "Invalid image URL or path"
            });
        }

        let validatedSpecs = {};
        if (specifications !== undefined) {
            if (!isPlainObject(specifications) || hasUnsafeMongoKeys(specifications)) {
                return res.status(400).json({
                    success: false,
                    message: "Specifications must be a valid object without unsafe keys"
                });
            }
            validatedSpecs = specifications;
        }

        const sensorSpecCheck = parseSensorSpecsInput(sensorSpecs);
        if (!sensorSpecCheck.valid) {
            return res.status(400).json({
                success: false,
                message: sensorSpecCheck.message
            });
        }

        // Normalize MIDC industrialArea if explicitly provided or derivable from location
        let normalizedArea;
        if (industrialArea !== undefined && industrialArea !== null && industrialArea !== "") {
            normalizedArea = normalizeIndustrialArea(industrialArea);
            if (!normalizedArea) {
                return res.status(400).json({
                    success: false,
                    message: "industrialArea must be one of: Hingna MIDC, Butibori MIDC, MIHAN, Kalmeshwar MIDC"
                });
            }
        } else {
            normalizedArea = normalizeIndustrialArea(location) || undefined;
        }

        let geoLocation;
        if (coordinates !== undefined && coordinates !== null) {
            const parsedCoords = parseCoordinatesInput(coordinates);
            if (!parsedCoords) {
                return res.status(400).json({
                    success: false,
                    message: "coordinates must be a valid [longitude, latitude] pair"
                });
            }
            geoLocation = buildGeoPoint(parsedCoords);
        } else if (normalizedArea) {
            geoLocation = buildGeoPoint(getAreaHubCoordinates(normalizedArea));
        }

        const businessResult = await resolveAuthorizedBusinessId(businessId, req.user);
        if (businessResult.status) {
            return res.status(businessResult.status).json({
                success: false,
                message: businessResult.message
            });
        }

        const sparePart = await SparePart.create({
            name: name.trim(),
            brand: brand.trim(),
            partNumber: partNumber.trim(),
            category: category.trim(),
            description: isNonEmptyString(description) ? description.trim() : "",
            price: parsedPrice,
            quantity: parsedQuantity,
            unit: isNonEmptyString(unit) ? unit.trim() : "pcs",
            condition: isNonEmptyString(condition) ? condition.trim() : "New",
            lowStockThreshold: parsedThreshold,
            sellerId: req.user.userId,
            businessId: businessResult.businessId,
            location: location.trim(),
            industrialArea: normalizedArea,
            geoLocation,
            image: imageCheck.value,
            specifications: validatedSpecs,
            sensorSpecs: sensorSpecCheck.value
        });

        return res.status(201).json({
            success: true,
            message: "Spare part added successfully",
            sparePart
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/parts (marketplace search, filter, sort, pagination; no public seller PII)
const getAllSpareParts = async (req, res, next) => {
    try {
        const query = req.query || {};
        const filter = { isActive: true };

        if (query.inStock !== "false") {
            filter.quantity = { $gt: 0 };
        }

        const searchTerm = isNonEmptyString(query.q)
            ? query.q.trim()
            : isNonEmptyString(query.search)
                ? query.search.trim()
                : "";

        if (searchTerm) {
            const rx = new RegExp(escapeRegex(searchTerm), "i");
            filter.$or = [
                { name: rx },
                { brand: rx },
                { partNumber: rx },
                { category: rx },
                { description: rx }
            ];
        }

        if (isNonEmptyString(query.category)) {
            const cat = query.category.trim();
            if (!PART_CATEGORIES.includes(cat)) {
                return res.status(400).json({
                    success: false,
                    message: `category must be one of: ${PART_CATEGORIES.join(", ")}`
                });
            }
            filter.category = cat;
        }

        if (isNonEmptyString(query.brand)) {
            filter.brand = new RegExp(`^${escapeRegex(query.brand.trim())}$`, "i");
        }

        if (isNonEmptyString(query.industrialArea)) {
            const area = normalizeIndustrialArea(query.industrialArea);
            if (!area) {
                return res.status(400).json({
                    success: false,
                    message: "industrialArea must be one of: Hingna MIDC, Butibori MIDC, MIHAN, Kalmeshwar MIDC"
                });
            }
            filter.industrialArea = area;
        }

        if (isNonEmptyString(query.location)) {
            filter.location = new RegExp(escapeRegex(query.location.trim()), "i");
        }

        if (isNonEmptyString(query.condition)) {
            const cond = query.condition.trim();
            if (!PART_CONDITIONS.includes(cond)) {
                return res.status(400).json({
                    success: false,
                    message: `condition must be one of: ${PART_CONDITIONS.join(", ")}`
                });
            }
            filter.condition = cond;
        }

        if (query.verifiedOnly === "true") {
            filter.verificationStatus = "Verified";
        }

        if (query.minPrice !== undefined || query.maxPrice !== undefined) {
            const priceFilter = {};
            if (query.minPrice !== undefined && query.minPrice !== "") {
                const minP = parseStrictNonNegativeNumber(query.minPrice);
                if (minP === null) {
                    return res.status(400).json({
                        success: false,
                        message: "minPrice must be a non-negative number"
                    });
                }
                priceFilter.$gte = minP;
            }
            if (query.maxPrice !== undefined && query.maxPrice !== "") {
                const maxP = parseStrictNonNegativeNumber(query.maxPrice);
                if (maxP === null) {
                    return res.status(400).json({
                        success: false,
                        message: "maxPrice must be a non-negative number"
                    });
                }
                priceFilter.$lte = maxP;
            }
            if (Object.keys(priceFilter).length > 0) {
                filter.price = priceFilter;
            }
        }

        // Optional direct sensor parameter filters
        for (const key of SENSOR_SPEC_KEYS) {
            if (isNonEmptyString(query[key])) {
                filter[`sensorSpecs.${key}`] = new RegExp(escapeRegex(query[key].trim()), "i");
            }
        }

        const sortKey = isNonEmptyString(query.sort) ? query.sort.trim() : "newest";
        const sortSpec = SORT_OPTIONS[sortKey] || SORT_OPTIONS.newest;

        const hasPagination = query.page !== undefined || query.limit !== undefined;
        const page = Math.max(1, parseInt(query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 50));
        const skip = (page - 1) * limit;

        const findQuery = SparePart.find(filter)
            .populate("sellerId", "fullName")
            .populate("businessId", "businessName industrialArea")
            .sort(sortSpec);

        if (hasPagination) {
            const [parts, total] = await Promise.all([
                findQuery.skip(skip).limit(limit),
                SparePart.countDocuments(filter)
            ]);

            return res.status(200).json({
                success: true,
                count: parts.length,
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit) || 1,
                spareParts: parts
            });
        }

        const parts = await findQuery;

        return res.status(200).json({
            success: true,
            count: parts.length,
            spareParts: parts
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/parts/:id
const getSparePartById = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid spare part ID format"
            });
        }

        const sparePart = await SparePart.findOne({ _id: req.params.id, isActive: true })
            .populate("sellerId", "fullName")
            .populate("businessId", "businessName businessType industrialArea address location");

        if (!sparePart) {
            return res.status(404).json({
                success: false,
                message: "Spare part not found"
            });
        }

        return res.status(200).json({
            success: true,
            sparePart
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/parts/mine
const getMySpareParts = async (req, res, next) => {
    try {
        if (req.user.role !== "Seller") {
            return res.status(403).json({
                success: false,
                message: "Only sellers can view their inventory"
            });
        }

        const filter = { sellerId: req.user.userId };
        if (isNonEmptyString(req.query.q)) {
            const rx = new RegExp(escapeRegex(req.query.q.trim()), "i");
            filter.$or = [{ name: rx }, { brand: rx }, { partNumber: rx }];
        }

        let parts = await SparePart.find(filter).sort({ createdAt: -1 });

        if (isNonEmptyString(req.query.status)) {
            const target = req.query.status.trim();
            parts = parts.filter((p) => p.inventoryStatus === target);
        }

        return res.status(200).json({
            success: true,
            count: parts.length,
            spareParts: parts
        });
    } catch (error) {
        return next(error);
    }
};

// PUT /api/parts/:id
const updateSparePart = async (req, res, next) => {
    try {
        if (req.user.role !== "Seller") {
            return res.status(403).json({
                success: false,
                message: "Only sellers can update inventory"
            });
        }

        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid spare part ID format"
            });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const updates = {};

        for (const field of ALLOWED_STRING_UPDATE_FIELDS) {
            if (body[field] !== undefined) {
                if (!isNonEmptyString(body[field])) {
                    return res.status(400).json({
                        success: false,
                        message: `${field} must be a non-empty string`
                    });
                }
                updates[field] = body[field].trim();
            }
        }

        if (body.description !== undefined) {
            if (typeof body.description !== "string") {
                return res.status(400).json({ success: false, message: "description must be a string" });
            }
            updates.description = body.description.trim();
        }

        if (body.unit !== undefined) {
            if (!isNonEmptyString(body.unit)) {
                return res.status(400).json({ success: false, message: "unit must be a non-empty string" });
            }
            updates.unit = body.unit.trim();
        }

        if (body.condition !== undefined) {
            if (!isNonEmptyString(body.condition) || !PART_CONDITIONS.includes(body.condition.trim())) {
                return res.status(400).json({
                    success: false,
                    message: `condition must be one of: ${PART_CONDITIONS.join(", ")}`
                });
            }
            updates.condition = body.condition.trim();
        }

        if (body.lowStockThreshold !== undefined) {
            const parsedThreshold = parseStrictNonNegativeInteger(body.lowStockThreshold);
            if (parsedThreshold === null) {
                return res.status(400).json({
                    success: false,
                    message: "lowStockThreshold must be a non-negative integer"
                });
            }
            updates.lowStockThreshold = parsedThreshold;
        }

        if (body.price !== undefined) {
            const parsedPrice = parseStrictNonNegativeNumber(body.price);
            if (parsedPrice === null) {
                return res.status(400).json({
                    success: false,
                    message: "Price must be a non-negative number"
                });
            }
            updates.price = parsedPrice;
        }

        if (body.quantity !== undefined) {
            const parsedQuantity = parseStrictNonNegativeInteger(body.quantity);
            if (parsedQuantity === null) {
                return res.status(400).json({
                    success: false,
                    message: "Quantity must be a non-negative integer"
                });
            }
            updates.quantity = parsedQuantity;
        }

        if (body.image !== undefined) {
            const imageCheck = sanitizeImagePath(body.image);
            if (!imageCheck.valid) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid image URL or path"
                });
            }
            updates.image = imageCheck.value;
        }

        if (body.specifications !== undefined) {
            if (!isPlainObject(body.specifications) || hasUnsafeMongoKeys(body.specifications)) {
                return res.status(400).json({
                    success: false,
                    message: "Specifications must be a valid object without unsafe keys"
                });
            }
            updates.specifications = body.specifications;
        }

        if (body.sensorSpecs !== undefined) {
            const sensorSpecCheck = parseSensorSpecsInput(body.sensorSpecs);
            if (!sensorSpecCheck.valid) {
                return res.status(400).json({
                    success: false,
                    message: sensorSpecCheck.message
                });
            }
            updates.sensorSpecs = sensorSpecCheck.value;
        }

        if (body.industrialArea !== undefined) {
            const area = normalizeIndustrialArea(body.industrialArea);
            if (!area) {
                return res.status(400).json({
                    success: false,
                    message: "industrialArea must be one of: Hingna MIDC, Butibori MIDC, MIHAN, Kalmeshwar MIDC"
                });
            }
            updates.industrialArea = area;
            if (body.coordinates === undefined) {
                updates.geoLocation = buildGeoPoint(getAreaHubCoordinates(area));
            }
        }

        if (body.coordinates !== undefined) {
            const coords = parseCoordinatesInput(body.coordinates);
            if (!coords) {
                return res.status(400).json({
                    success: false,
                    message: "coordinates must be a valid [longitude, latitude] pair"
                });
            }
            updates.geoLocation = buildGeoPoint(coords);
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided for update"
            });
        }

        // Guard against lowering quantity below currently reservedQuantity (handles missing field)
        const queryFilter = {
            _id: req.params.id,
            sellerId: req.user.userId
        };
        if (updates.quantity !== undefined) {
            queryFilter.$expr = {
                $lte: [{ $ifNull: ["$reservedQuantity", 0] }, updates.quantity]
            };
        }

        const sparePart = await SparePart.findOneAndUpdate(
            queryFilter,
            { $set: updates },
            {
                returnDocument: "after",
                runValidators: true
            }
        );

        if (!sparePart) {
            if (updates.quantity !== undefined) {
                const existing = await SparePart.findOne({
                    _id: req.params.id,
                    sellerId: req.user.userId
                }).select("reservedQuantity");
                if (existing && (existing.reservedQuantity || 0) > updates.quantity) {
                    return res.status(409).json({
                        success: false,
                        message: `Cannot reduce quantity below currently reserved stock (${existing.reservedQuantity})`
                    });
                }
            }

            return res.status(404).json({
                success: false,
                message: "Spare part not found in your inventory"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Spare part updated successfully",
            sparePart
        });
    } catch (error) {
        return next(error);
    }
};

// DELETE /api/parts/:id
const deleteSparePart = async (req, res, next) => {
    try {
        if (req.user.role !== "Seller") {
            return res.status(403).json({
                success: false,
                message: "Only sellers can delete inventory"
            });
        }

        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid spare part ID format"
            });
        }

        const activeReservations = await Reservation.countDocuments({
            sparePartId: req.params.id,
            status: "Active"
        });

        if (activeReservations > 0) {
            return res.status(409).json({
                success: false,
                message: "Cannot deactivate a spare part while active reservations exist"
            });
        }

        const sparePart = await SparePart.findOneAndUpdate(
            {
                _id: req.params.id,
                sellerId: req.user.userId
            },
            {
                $set: { isActive: false }
            },
            {
                returnDocument: "after"
            }
        );

        if (!sparePart) {
            return res.status(404).json({
                success: false,
                message: "Spare part not found in your inventory"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Spare part listing deactivated successfully"
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/parts/:id/reactivate
const reactivateSparePart = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid spare part ID format"
            });
        }

        const sparePart = await SparePart.findOneAndUpdate(
            { _id: req.params.id, sellerId: req.user.userId },
            { $set: { isActive: true } },
            { returnDocument: "after" }
        );

        if (!sparePart) {
            return res.status(404).json({
                success: false,
                message: "Spare part not found in your inventory"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Spare part listing reactivated successfully",
            sparePart
        });
    } catch (error) {
        return next(error);
    }
};

const removeUploadedFileQuietly = (filePath) => {
    if (!filePath) return;
    try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
        // Ignore cleanup failure
    }
};

// POST /api/parts/:id/image
const uploadPartImageHandler = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            removeUploadedFileQuietly(req.file?.path);
            return res.status(400).json({
                success: false,
                message: "Invalid spare part ID format"
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload an image file in field 'image'"
            });
        }

        const imagePath = `/uploads/parts/${req.file.filename}`;
        const sparePart = await SparePart.findOneAndUpdate(
            { _id: req.params.id, sellerId: req.user.userId },
            { $set: { image: imagePath } },
            { returnDocument: "after" }
        );

        if (!sparePart) {
            removeUploadedFileQuietly(req.file.path);
            return res.status(404).json({
                success: false,
                message: "Spare part not found in your inventory"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Part image uploaded successfully",
            image: imagePath,
            sparePart
        });
    } catch (error) {
        removeUploadedFileQuietly(req.file?.path);
        return next(error);
    }
};

// POST /api/parts/:id/verify-stock
const verifyStock = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid spare part ID format"
            });
        }

        const existing = await SparePart.findOne({
            _id: req.params.id,
            sellerId: req.user.userId
        });

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Spare part not found in your inventory"
            });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        let confirmedQuantity = existing.quantity;
        if (body.quantity !== undefined) {
            const parsed = parseStrictNonNegativeInteger(body.quantity);
            if (parsed === null) {
                return res.status(400).json({
                    success: false,
                    message: "quantity must be a non-negative integer"
                });
            }
            if (parsed < (existing.reservedQuantity || 0)) {
                return res.status(409).json({
                    success: false,
                    message: `Confirmed quantity cannot be less than reserved stock (${existing.reservedQuantity})`
                });
            }
            confirmedQuantity = parsed;
        }

        const availableAfter = confirmedQuantity - (existing.reservedQuantity || 0);
        const verificationStatus = availableAfter > 0 ? "Verified" : "OutOfStock";

        const sparePart = await SparePart.findOneAndUpdate(
            {
                _id: req.params.id,
                sellerId: req.user.userId,
                $expr: {
                    $lte: [{ $ifNull: ["$reservedQuantity", 0] }, confirmedQuantity]
                }
            },
            {
                $set: {
                    quantity: confirmedQuantity,
                    stockVerifiedAt: new Date(),
                    stockVerifiedBy: req.user.userId,
                    verificationStatus
                }
            },
            { returnDocument: "after" }
        );

        if (!sparePart) {
            return res.status(409).json({
                success: false,
                message: "Stock changed concurrently; please re-verify"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Physical stock verified successfully",
            sparePart
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/parts/compatibility/check
const checkCompatibility = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const { requiredSpecs, candidateSpecs, sparePartId } = body;

        if (!isPlainObject(requiredSpecs) || hasUnsafeMongoKeys(requiredSpecs)) {
            return res.status(400).json({
                success: false,
                message: "requiredSpecs must be a valid object"
            });
        }

        let targetSpecs = null;
        let sparePart = null;

        if (sparePartId !== undefined && sparePartId !== null && sparePartId !== "") {
            if (!isValidObjectId(sparePartId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid sparePartId format"
                });
            }
            sparePart = await SparePart.findById(sparePartId)
                .select("name brand partNumber category sensorSpecs specifications");
            if (!sparePart) {
                return res.status(404).json({
                    success: false,
                    message: "Spare part not found"
                });
            }
            const partSensorSpecs = sparePart.sensorSpecs && typeof sparePart.sensorSpecs.toObject === "function"
                ? sparePart.sensorSpecs.toObject()
                : (sparePart.sensorSpecs || {});
            targetSpecs = Object.values(partSensorSpecs).some(Boolean)
                ? partSensorSpecs
                : (sparePart.specifications || {});
        } else if (isPlainObject(candidateSpecs) && !hasUnsafeMongoKeys(candidateSpecs)) {
            targetSpecs = candidateSpecs;
        } else {
            return res.status(400).json({
                success: false,
                message: "Provide either candidateSpecs object or sparePartId"
            });
        }

        const result = evaluateSensorCompatibility(requiredSpecs, targetSpecs);

        return res.status(200).json({
            success: true,
            sparePartId: sparePart ? sparePart._id : undefined,
            ...result
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/parts/compatibility/match
const matchCompatibleParts = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const { requiredSpecs, category, industrialArea, includeIncompatible, limit } = body;

        if (!isPlainObject(requiredSpecs) || hasUnsafeMongoKeys(requiredSpecs)) {
            return res.status(400).json({
                success: false,
                message: "requiredSpecs must be a valid object"
            });
        }

        const filter = { isActive: true, quantity: { $gt: 0 } };
        if (isNonEmptyString(category)) {
            filter.category = category.trim();
        }
        if (isNonEmptyString(industrialArea)) {
            const area = normalizeIndustrialArea(industrialArea);
            if (!area) {
                return res.status(400).json({
                    success: false,
                    message: "industrialArea must be one of: Hingna MIDC, Butibori MIDC, MIHAN, Kalmeshwar MIDC"
                });
            }
            filter.industrialArea = area;
        }

        const maxResults = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

        const parts = await SparePart.find(filter)
            .populate("sellerId", "fullName")
            .populate("businessId", "businessName industrialArea location")
            .limit(200);

        let matches = parts.map((part) => {
            const partObj = typeof part.toObject === "function" ? part.toObject() : part;
            const partSensorSpecs = partObj.sensorSpecs || {};
            const sourceSpecs = Object.values(partSensorSpecs).some(Boolean)
                ? partSensorSpecs
                : (partObj.specifications || {});
            const compatibility = evaluateSensorCompatibility(requiredSpecs, sourceSpecs);
            return {
                sparePart: partObj,
                compatibility
            };
        });

        if (includeIncompatible !== true) {
            matches = matches.filter((m) => m.compatibility.verdict !== "Incompatible");
        }

        matches.sort((a, b) => {
            const rankDiff = (VERDICT_RANK[b.compatibility.verdict] || 0) - (VERDICT_RANK[a.compatibility.verdict] || 0);
            if (rankDiff !== 0) return rankDiff;
            return b.compatibility.score - a.compatibility.score;
        });

        matches = matches.slice(0, maxResults);

        return res.status(200).json({
            success: true,
            count: matches.length,
            matches
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    addSparePart,
    getAllSpareParts,
    getSparePartById,
    getMySpareParts,
    updateSparePart,
    deleteSparePart,
    reactivateSparePart,
    uploadPartImageHandler,
    verifyStock,
    checkCompatibility,
    matchCompatibleParts
};
