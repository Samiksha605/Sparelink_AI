const User = require("../models/User");
const Business = require("../models/Business");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getEnvConfig } = require("../config/env");
const {
    isValidObjectId,
    isNonEmptyString,
    isValidEmail,
    isValidPhone
} = require("../utils/validation");

const MAX_PASSWORD_LENGTH = 128;

const signAuthToken = (user) => {
    const { jwtSecret, jwtExpiresIn } = getEnvConfig();
    return jwt.sign(
        { userId: user._id.toString(), role: user.role },
        jwtSecret,
        { algorithm: "HS256", expiresIn: jwtExpiresIn }
    );
};

// Register a new user
const registerUser = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const { fullName, email, password, phone, role, businessId } = body;

        // Check required string fields
        if (
            !isNonEmptyString(fullName) ||
            !isNonEmptyString(email) ||
            !isNonEmptyString(password) ||
            !isNonEmptyString(phone) ||
            !isNonEmptyString(role)
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required fields"
            });
        }

        const normalizedName = fullName.trim();
        const normalizedEmail = email.toLowerCase().trim();
        const normalizedPhone = phone.trim();
        const normalizedRole = role.trim();

        // Validate email format
        if (!isValidEmail(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid email address"
            });
        }

        // Validate phone format
        if (!isValidPhone(normalizedPhone)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid phone number"
            });
        }

        // Validate role
        if (!["Buyer", "Seller"].includes(normalizedRole)) {
            return res.status(400).json({
                success: false,
                message: "Role must be Buyer or Seller"
            });
        }

        // Check password length (protect against bcrypt DoS on huge strings)
        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters"
            });
        }

        if (password.length > MAX_PASSWORD_LENGTH) {
            return res.status(400).json({
                success: false,
                message: `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`
            });
        }

        // Validate businessId if supplied (prevent hijacking another user's business)
        let verifiedBusinessId = null;
        if (businessId !== undefined && businessId !== null && businessId !== "") {
            if (!isValidObjectId(businessId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid businessId format"
                });
            }

            const business = await Business.findById(businessId).select("_id ownerId");
            if (!business) {
                return res.status(404).json({
                    success: false,
                    message: "Business not found"
                });
            }

            if (business.ownerId) {
                return res.status(403).json({
                    success: false,
                    message: "You are not authorized to link this business"
                });
            }

            const existingLinkedUser = await User.findOne({ businessId: business._id }).select("_id");
            if (existingLinkedUser) {
                return res.status(403).json({
                    success: false,
                    message: "You are not authorized to link this business"
                });
            }

            verifiedBusinessId = business._id;
        }

        // Check whether email is already registered
        const existingUser = await User.findOne({ email: normalizedEmail }).select("_id");

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }

        // Hash the password
        const hashedPassword = await bcrypt.hash(password, 12);

        // Create user
        const user = await User.create({
            fullName: normalizedName,
            email: normalizedEmail,
            password: hashedPassword,
            phone: normalizedPhone,
            role: normalizedRole,
            businessId: verifiedBusinessId
        });

        // Claim ownership of unowned business record atomically if linked during registration
        if (verifiedBusinessId) {
            const claimedBusiness = await Business.findOneAndUpdate(
                { _id: verifiedBusinessId, ownerId: null },
                { $set: { ownerId: user._id } },
                { returnDocument: "after" }
            );

            if (!claimedBusiness) {
                await User.findByIdAndDelete(user._id);
                return res.status(403).json({
                    success: false,
                    message: "You are not authorized to link this business"
                });
            }
        }

        // Generate JWT
        const token = signAuthToken(user);

        // Send response without password
        return res.status(201).json({
            success: true,
            message: "Account registered successfully",
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                phone: user.phone,
                role: user.role,
                businessId: user.businessId
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }

        return next(error);
    }
};

// Login an existing user
const loginUser = async (req, res, next) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const { email, password } = body;

        // Check required fields
        if (!isNonEmptyString(email) || typeof password !== "string" || password.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please provide email and password"
            });
        }

        const normalizedEmail = email.toLowerCase().trim();
        if (!isValidEmail(normalizedEmail)) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        if (password.length > MAX_PASSWORD_LENGTH) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        // Find user by email (explicitly select password hash)
        const user = await User.findOne({ email: normalizedEmail }).select("+password");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        if (user.isActive === false) {
            return res.status(403).json({
                success: false,
                message: "Account is deactivated"
            });
        }

        // Compare entered password with stored hashed password
        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        // Generate JWT
        const token = signAuthToken(user);

        // Send successful response
        return res.status(200).json({
            success: true,
            message: "Login successful",
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                phone: user.phone,
                role: user.role,
                businessId: user.businessId
            }
        });

    } catch (error) {
        return next(error);
    }
};

// Get logged-in user's profile
const getMe = async (req, res, next) => {
    try {
        const user = await User.findById(req.user.userId)
            .select("-password");

        if (!user || user.isActive === false) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            user
        });

    } catch (error) {
        return next(error);
    }
};

module.exports = { registerUser, loginUser, getMe };