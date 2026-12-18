const Business = require("../models/Business");
const User = require("../models/User");
const {
    INDUSTRIAL_AREAS,
    BUSINESS_TYPES,
    normalizeIndustrialArea
} = require("../config/constants");
const {
    isValidObjectId,
    isNonEmptyString,
    isValidEmail,
    isValidPhone
} = require("../utils/validation");
const {
    resolveAreaAndLocation,
    parseCoordinatesInput,
    calculateDistanceKm
} = require("../services/locationService");

const PUBLIC_BUSINESS_PROJECTION =
    "businessName businessType industrialArea address description gstNumber location isActive createdAt updatedAt";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/businesses/areas
const getIndustrialAreas = (req, res) => {
    const areas = Object.values(INDUSTRIAL_AREAS).map((area) => ({
        name: area.name,
        city: area.city,
        state: area.state,
        coordinates: [...area.coordinates],
        coordinatesNote: "Reference MIDC hub coordinates [longitude, latitude]"
    }));

    return res.status(200).json({
        success: true,
        count: areas.length,
        areas
    });
};

// POST /api/businesses
const registerBusiness = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const {
            businessName,
            businessType,
            contactPerson,
            email,
            phone,
            address,
            industrialArea,
            location,
            description,
            gstNumber
        } = body;

        if (
            !isNonEmptyString(businessName) ||
            !isNonEmptyString(businessType) ||
            !isNonEmptyString(contactPerson) ||
            !isNonEmptyString(email) ||
            !isNonEmptyString(phone) ||
            !isNonEmptyString(address) ||
            !isNonEmptyString(industrialArea)
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required business details"
            });
        }

        if (!BUSINESS_TYPES.includes(businessType.trim())) {
            return res.status(400).json({
                success: false,
                message: `businessType must be one of: ${BUSINESS_TYPES.join(", ")}`
            });
        }

        if (!isValidEmail(email)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid business email address"
            });
        }

        if (!isValidPhone(phone)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid business phone number"
            });
        }

        const areaResolved = resolveAreaAndLocation(industrialArea, location);
        if (areaResolved.error) {
            return res.status(400).json({
                success: false,
                message: areaResolved.error
            });
        }

        // Prevent creating multiple businesses when user already linked one
        const existingOwned = await Business.findOne({ ownerId: req.user.userId, isActive: true }).select("_id");
        if (existingOwned) {
            return res.status(409).json({
                success: false,
                message: "You already have an active business profile linked to your account"
            });
        }

        const business = await Business.create({
            ownerId: req.user.userId,
            businessName: businessName.trim(),
            businessType: businessType.trim(),
            contactPerson: contactPerson.trim(),
            email: email.toLowerCase().trim(),
            phone: phone.trim(),
            address: address.trim(),
            industrialArea: areaResolved.industrialArea,
            location: areaResolved.location,
            description: isNonEmptyString(description) ? description.trim() : "",
            gstNumber: isNonEmptyString(gstNumber) ? gstNumber.trim().toUpperCase() : ""
        });

        await User.findByIdAndUpdate(req.user.userId, {
            $set: { businessId: business._id }
        });

        return res.status(201).json({
            success: true,
            message: "Business profile created successfully",
            coordinatesSource: areaResolved.coordinatesSource,
            business
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/businesses/mine
const getMyBusiness = async (req, res, next) => {
    try {
        const business = await Business.findOne({
            $or: [
                { ownerId: req.user.userId },
                ...(req.user.businessId ? [{ _id: req.user.businessId }] : [])
            ]
        });

        if (!business) {
            return res.status(404).json({
                success: false,
                message: "No business profile found for your account"
            });
        }

        return res.status(200).json({
            success: true,
            business
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/businesses
const listBusinesses = async (req, res, next) => {
    try {
        const filter = { isActive: true };

        if (isNonEmptyString(req.query.businessType)) {
            const bt = req.query.businessType.trim();
            if (!BUSINESS_TYPES.includes(bt)) {
                return res.status(400).json({
                    success: false,
                    message: `businessType must be one of: ${BUSINESS_TYPES.join(", ")}`
                });
            }
            filter.businessType = bt;
        }

        if (isNonEmptyString(req.query.industrialArea)) {
            const normalized = normalizeIndustrialArea(req.query.industrialArea);
            if (!normalized) {
                return res.status(400).json({
                    success: false,
                    message: "industrialArea must be one of: Hingna MIDC, Butibori MIDC, MIHAN, Kalmeshwar MIDC"
                });
            }
            filter.industrialArea = normalized;
        }

        if (isNonEmptyString(req.query.q)) {
            const rx = new RegExp(escapeRegex(req.query.q.trim()), "i");
            filter.$or = [{ businessName: rx }, { address: rx }, { description: rx }];
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const skip = (page - 1) * limit;

        const [businesses, total] = await Promise.all([
            Business.find(filter)
                .select(PUBLIC_BUSINESS_PROJECTION)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Business.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            count: businesses.length,
            total,
            page,
            totalPages: Math.ceil(total / limit) || 1,
            businesses
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/businesses/discover
const discoverNearbySuppliers = async (req, res, next) => {
    try {
        const businessType = isNonEmptyString(req.query.businessType)
            ? req.query.businessType.trim()
            : "Supplier";

        if (!BUSINESS_TYPES.includes(businessType)) {
            return res.status(400).json({
                success: false,
                message: `businessType must be one of: ${BUSINESS_TYPES.join(", ")}`
            });
        }

        const filter = { isActive: true, businessType };

        let originCoords = null;
        let originLabel = null;

        if (isNonEmptyString(req.query.industrialArea)) {
            const normalized = normalizeIndustrialArea(req.query.industrialArea);
            if (!normalized) {
                return res.status(400).json({
                    success: false,
                    message: "industrialArea must be one of: Hingna MIDC, Butibori MIDC, MIHAN, Kalmeshwar MIDC"
                });
            }
            if (req.query.strictArea === "true") {
                filter.industrialArea = normalized;
            }
            originCoords = [...INDUSTRIAL_AREAS[normalized].coordinates];
            originLabel = normalized;
        }

        if (req.query.lat !== undefined || req.query.lng !== undefined) {
            const parsed = parseCoordinatesInput({ lat: req.query.lat, lng: req.query.lng });
            if (!parsed) {
                return res.status(400).json({
                    success: false,
                    message: "Both lat and lng must be valid coordinates"
                });
            }
            originCoords = parsed;
            originLabel = "custom_coordinates";
        }

        const radiusKmRaw = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : null;
        if (radiusKmRaw !== null && (!Number.isFinite(radiusKmRaw) || radiusKmRaw <= 0 || radiusKmRaw > 500)) {
            return res.status(400).json({
                success: false,
                message: "radiusKm must be a positive number up to 500"
            });
        }

        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));

        if (originCoords && radiusKmRaw !== null) {
            filter.location = {
                $geoWithin: {
                    $centerSphere: [originCoords, radiusKmRaw / 6378.1]
                }
            };
        }

        const businesses = await Business.find(filter)
            .select(PUBLIC_BUSINESS_PROJECTION)
            .limit(200);

        let suppliers = businesses.map((biz) => {
            const obj = typeof biz.toObject === "function" ? biz.toObject() : { ...biz };
            const coords = obj.location && Array.isArray(obj.location.coordinates)
                ? obj.location.coordinates
                : null;
            const distanceKm = originCoords && coords
                ? calculateDistanceKm(originCoords, coords)
                : null;
            return {
                ...obj,
                distanceKm
            };
        });

        if (originCoords) {
            suppliers.sort((a, b) => {
                if (a.distanceKm === null && b.distanceKm === null) return 0;
                if (a.distanceKm === null) return 1;
                if (b.distanceKm === null) return -1;
                return a.distanceKm - b.distanceKm;
            });
        }

        suppliers = suppliers.slice(0, limit);

        return res.status(200).json({
            success: true,
            origin: originCoords ? { label: originLabel, coordinates: originCoords } : null,
            radiusKm: radiusKmRaw,
            count: suppliers.length,
            suppliers
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/businesses/:id
const getBusinessById = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid business ID format"
            });
        }

        const business = await Business.findOne({ _id: req.params.id, isActive: true })
            .select(PUBLIC_BUSINESS_PROJECTION);

        if (!business) {
            return res.status(404).json({
                success: false,
                message: "Business not found"
            });
        }

        return res.status(200).json({
            success: true,
            business
        });
    } catch (error) {
        return next(error);
    }
};

// PUT /api/businesses/:id
const updateBusiness = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid business ID format"
            });
        }

        const existing = await Business.findOne({
            _id: req.params.id,
            ownerId: req.user.userId
        });

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Business not found or you are not the owner"
            });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const updates = {};

        for (const field of ["businessName", "contactPerson", "address"]) {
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

        if (body.businessType !== undefined) {
            if (!isNonEmptyString(body.businessType) || !BUSINESS_TYPES.includes(body.businessType.trim())) {
                return res.status(400).json({
                    success: false,
                    message: `businessType must be one of: ${BUSINESS_TYPES.join(", ")}`
                });
            }
            updates.businessType = body.businessType.trim();
        }

        if (body.email !== undefined) {
            if (!isValidEmail(body.email)) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide a valid email address"
                });
            }
            updates.email = body.email.toLowerCase().trim();
        }

        if (body.phone !== undefined) {
            if (!isValidPhone(body.phone)) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide a valid phone number"
                });
            }
            updates.phone = body.phone.trim();
        }

        if (body.description !== undefined) {
            if (typeof body.description !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "description must be a string"
                });
            }
            updates.description = body.description.trim();
        }

        if (body.gstNumber !== undefined) {
            if (typeof body.gstNumber !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "gstNumber must be a string"
                });
            }
            updates.gstNumber = body.gstNumber.trim().toUpperCase();
        }

        if (body.industrialArea !== undefined || body.location !== undefined) {
            const areaToResolve = body.industrialArea !== undefined
                ? body.industrialArea
                : existing.industrialArea;
            const resolved = resolveAreaAndLocation(areaToResolve, body.location);
            if (resolved.error) {
                return res.status(400).json({
                    success: false,
                    message: resolved.error
                });
            }
            updates.industrialArea = resolved.industrialArea;
            updates.location = resolved.location;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided for update"
            });
        }

        const business = await Business.findOneAndUpdate(
            { _id: req.params.id, ownerId: req.user.userId },
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        );

        return res.status(200).json({
            success: true,
            message: "Business profile updated successfully",
            business
        });
    } catch (error) {
        return next(error);
    }
};

// DELETE /api/businesses/:id
const deleteBusiness = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid business ID format"
            });
        }

        const business = await Business.findOneAndUpdate(
            { _id: req.params.id, ownerId: req.user.userId },
            { $set: { isActive: false } },
            { returnDocument: "after" }
        );

        if (!business) {
            return res.status(404).json({
                success: false,
                message: "Business not found or you are not the owner"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Business profile deactivated successfully"
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    getIndustrialAreas,
    registerBusiness,
    getMyBusiness,
    listBusinesses,
    discoverNearbySuppliers,
    getBusinessById,
    updateBusiness,
    deleteBusiness
};
