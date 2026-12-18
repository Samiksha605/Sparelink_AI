const { describe, it, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

// Set isolated test environment variables before loading app
const TEST_JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/sparelink_test_isolated";
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.CORS_ORIGIN = "http://localhost:5173";
process.env.REQUEST_BODY_LIMIT = "4kb";
process.env.RATE_LIMIT_MAX = "1000";
process.env.AUTH_RATE_LIMIT_MAX = "5";

const app = require("../app");
const { validateEnv } = require("../config/env");
const User = require("../models/User");
const Business = require("../models/Business");
const SparePart = require("../models/SparePart");
const { hasValidImageSignature, createImageUpload } = require("../middleware/uploadMiddleware");
const {
    isValidObjectId,
    parseStrictNonNegativeNumber,
    parseStrictNonNegativeInteger,
    hasUnsafeMongoKeys,
    sanitizeImagePath
} = require("../utils/validation");

let server;
let baseUrl;

const originals = {
    userFindById: User.findById,
    userFindOne: User.findOne,
    userCreate: User.create,
    userFindByIdAndDelete: User.findByIdAndDelete,
    businessFindById: Business.findById,
    businessFindOneAndUpdate: Business.findOneAndUpdate,
    partFind: SparePart.find,
    partCreate: SparePart.create,
    partFindOneAndUpdate: SparePart.findOneAndUpdate
};

const makeChainable = (resolvedValue) => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    then(onFulfilled, onRejected) {
        return Promise.resolve(resolvedValue).then(onFulfilled, onRejected);
    }
});

const SELLER_ID = new mongoose.Types.ObjectId().toString();
const BUYER_ID = new mongoose.Types.ObjectId().toString();
const OTHER_USER_ID = new mongoose.Types.ObjectId().toString();
const OWNED_BIZ_ID = new mongoose.Types.ObjectId().toString();
const OTHER_BIZ_ID = new mongoose.Types.ObjectId().toString();
const PART_ID = new mongoose.Types.ObjectId().toString();

const signToken = (userId, role) =>
    jwt.sign({ userId, role }, TEST_JWT_SECRET, { algorithm: "HS256", expiresIn: "1h" });

const mockActiveUser = (userObj) => {
    User.findById = (id) => {
        if (id.toString() === userObj._id.toString()) {
            return makeChainable(userObj);
        }
        return makeChainable(null);
    };
};

describe("SpareLink Phase 1 Hardening", () => {
    before(async () => {
        await new Promise((resolve) => {
            server = app.listen(0, "127.0.0.1", resolve);
        });
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    afterEach(() => {
        User.findById = originals.userFindById;
        User.findOne = originals.userFindOne;
        User.create = originals.userCreate;
        User.findByIdAndDelete = originals.userFindByIdAndDelete;
        Business.findById = originals.businessFindById;
        Business.findOneAndUpdate = originals.businessFindOneAndUpdate;
        SparePart.find = originals.partFind;
        SparePart.create = originals.partCreate;
        SparePart.findOneAndUpdate = originals.partFindOneAndUpdate;
    });

    // 1. Environment validation
    it("validates missing env vars without printing secret values", () => {
        const savedMongo = process.env.MONGO_URI;
        const savedSecret = process.env.JWT_SECRET;
        delete process.env.MONGO_URI;
        delete process.env.JWT_SECRET;

        assert.throws(
            () => validateEnv(),
            (err) =>
                err.code === "INVALID_ENV" &&
                err.message.includes("MONGO_URI") &&
                err.message.includes("JWT_SECRET")
        );

        process.env.MONGO_URI = savedMongo;
        process.env.JWT_SECRET = savedSecret;

        const result = validateEnv();
        assert.ok(Array.isArray(result.warnings));
    });

    // 2. Security headers, health, CORS, 404, JSON errors, body limits
    it("applies Helmet headers and disables x-powered-by", async () => {
        const res = await fetch(`${baseUrl}/api/health`);
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("x-powered-by"), null);
        assert.equal(res.headers.get("x-content-type-options"), "nosniff");
        const body = await res.json();
        assert.equal(body.success, true);
        assert.ok(typeof body.database === "string");
    });

    it("enforces configured CORS allowlist", async () => {
        const allowedRes = await fetch(`${baseUrl}/api/health`, {
            headers: { Origin: "http://localhost:5173" }
        });
        assert.equal(allowedRes.status, 200);
        assert.equal(allowedRes.headers.get("access-control-allow-origin"), "http://localhost:5173");

        const deniedRes = await fetch(`${baseUrl}/api/health`, {
            headers: { Origin: "https://evil.example.com" }
        });
        assert.equal(deniedRes.status, 403);
        const deniedBody = await deniedRes.json();
        assert.equal(deniedBody.success, false);
    });

    it("returns JSON 404 for unknown routes", async () => {
        const res = await fetch(`${baseUrl}/api/does-not-exist`);
        assert.equal(res.status, 404);
        const body = await res.json();
        assert.equal(body.success, false);
    });

    it("returns JSON 400 for malformed JSON bodies", async () => {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{invalid-json"
        });
        assert.equal(res.status, 400);
        const body = await res.json();
        assert.equal(body.success, false);
    });

    it("returns JSON 413 when JSON body exceeds configured limit", async () => {
        const oversized = JSON.stringify({ data: "a".repeat(8000) });
        const res = await fetch(`${baseUrl}/api/parts`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: oversized
        });
        assert.equal(res.status, 413);
        const body = await res.json();
        assert.equal(body.success, false);
    });

    // 3. Validation helpers
    it("strictly validates numbers, ObjectIds, unsafe Mongo keys, and image paths", () => {
        assert.equal(parseStrictNonNegativeNumber(""), null);
        assert.equal(parseStrictNonNegativeNumber(null), null);
        assert.equal(parseStrictNonNegativeNumber(true), null);
        assert.equal(parseStrictNonNegativeNumber(false), null);
        assert.equal(parseStrictNonNegativeNumber(-1), null);
        assert.equal(parseStrictNonNegativeNumber("12.5"), 12.5);
        assert.equal(parseStrictNonNegativeNumber(0), 0);

        assert.equal(parseStrictNonNegativeInteger(1.5), null);
        assert.equal(parseStrictNonNegativeInteger(""), null);
        assert.equal(parseStrictNonNegativeInteger(null), null);
        assert.equal(parseStrictNonNegativeInteger(true), null);
        assert.equal(parseStrictNonNegativeInteger("10"), 10);

        assert.equal(isValidObjectId("not-an-id"), false);
        assert.equal(isValidObjectId("123456789012"), false); // 12-char string is NOT a valid hex ObjectId
        assert.equal(isValidObjectId(SELLER_ID), true);

        assert.equal(hasUnsafeMongoKeys({ $ne: 1 }), true);
        assert.equal(hasUnsafeMongoKeys({ "a.b": 1 }), true);
        assert.equal(hasUnsafeMongoKeys({ rangeMm: 8 }), false);

        assert.equal(sanitizeImagePath("javascript:alert(1)").valid, false);
        assert.equal(sanitizeImagePath("/uploads/../.env").valid, false);
        assert.equal(sanitizeImagePath("/uploads/parts/abc.png").valid, true);
        assert.equal(sanitizeImagePath("https://example.com/part.jpg").valid, true);
    });

    // 4. Models & schemas
    it("sets select:false on User.password and avoids empty GeoJSON Point on Business", async () => {
        assert.equal(User.schema.path("password").options.select, false);
        assert.equal(User.schema.path("isActive").options.default, true);

        const biz = new Business({
            businessName: "Nagpur Precision",
            businessType: "Supplier",
            contactPerson: "A. Kumar",
            email: "info@example.com",
            phone: "9876543210",
            address: "Plot 12",
            industrialArea: "Hingna MIDC"
        });
        await biz.validate();
        assert.equal(biz.location?.type, undefined);

        const badPart = new SparePart({
            name: "Sensor",
            brand: "Omron",
            partNumber: "E2E-X5ME1",
            category: "Industrial Sensors",
            price: 500,
            quantity: 2.5,
            sellerId: SELLER_ID,
            location: "Hingna MIDC"
        });
        await assert.rejects(
            () => badPart.validate(),
            (err) => Boolean(err && err.errors && err.errors.quantity)
        );
    });

    // 5. Public PII exposure fix
    it("strips seller email and phone from GET /api/parts populate projection", async () => {
        const projections = [];
        SparePart.find = () => {
            const chain = {
                populate(field, select) {
                    projections.push({ field, select });
                    return chain;
                },
                sort() {
                    return Promise.resolve([
                        {
                            _id: PART_ID,
                            name: "Inductive Sensor",
                            brand: "Omron",
                            partNumber: "E2E-X5ME1",
                            category: "Industrial Sensors",
                            price: 1200,
                            quantity: 5,
                            sellerId: { _id: SELLER_ID, fullName: "Seller One" }
                        }
                    ]);
                }
            };
            return chain;
        };

        const res = await fetch(`${baseUrl}/api/parts`);
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.success, true);
        assert.equal(body.count, 1);

        const sellerPop = projections.find((p) => p.field === "sellerId");
        assert.ok(sellerPop);
        assert.equal(sellerPop.select, "fullName");
        assert.ok(!sellerPop.select.includes("email"));
        assert.ok(!sellerPop.select.includes("phone"));
    });

    // 6. Auth & role authorization & deactivated account
    it("blocks missing token, deactivated users, and Buyer access to Seller routes", async () => {
        const noAuthRes = await fetch(`${baseUrl}/api/parts/mine`);
        assert.equal(noAuthRes.status, 401);

        // Deactivated seller rejected
        mockActiveUser({ _id: SELLER_ID, role: "Seller", businessId: null, isActive: false });
        const deactivatedRes = await fetch(`${baseUrl}/api/parts/mine`, {
            headers: { Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}` }
        });
        assert.equal(deactivatedRes.status, 401);

        // Active buyer denied Seller-only route even if JWT claims Seller
        mockActiveUser({ _id: BUYER_ID, role: "Buyer", businessId: null, isActive: true });
        const buyerRes = await fetch(`${baseUrl}/api/parts/mine`, {
            headers: { Authorization: `Bearer ${signToken(BUYER_ID, "Seller")}` }
        });
        assert.equal(buyerRes.status, 403);
    });

    // 7. Inventory validation & unauthorized businessId & Mongoose errors
    it("rejects empty/null/boolean price & quantity and unauthorized businessId on POST /api/parts", async () => {
        mockActiveUser({ _id: SELLER_ID, role: "Seller", businessId: OWNED_BIZ_ID, isActive: true });
        const token = signToken(SELLER_ID, "Seller");

        for (const badPayload of [
            { price: "", quantity: 2 },
            { price: null, quantity: 2 },
            { price: true, quantity: 2 },
            { price: 100, quantity: "" },
            { price: 100, quantity: 1.5 }
        ]) {
            const res = await fetch(`${baseUrl}/api/parts`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    name: "Sensor",
                    brand: "Omron",
                    partNumber: "E2E-1",
                    category: "Industrial Sensors",
                    location: "Hingna MIDC",
                    ...badPayload
                })
            });
            assert.equal(res.status, 400);
        }

        // Unauthorized businessId belonging to another user
        Business.findById = () => makeChainable({ _id: OTHER_BIZ_ID, ownerId: OTHER_USER_ID });
        const bizRes = await fetch(`${baseUrl}/api/parts`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                name: "Sensor",
                brand: "Omron",
                partNumber: "E2E-2",
                category: "Industrial Sensors",
                price: 500,
                quantity: 3,
                location: "Hingna MIDC",
                businessId: OTHER_BIZ_ID
            })
        });
        assert.equal(bizRes.status, 403);

        // Duplicate key (11000) maps to 409
        SparePart.create = async () => {
            const err = new Error("duplicate");
            err.code = 11000;
            err.keyPattern = { sellerId: 1, partNumber: 1 };
            throw err;
        };
        const dupRes = await fetch(`${baseUrl}/api/parts`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                name: "Sensor",
                brand: "Omron",
                partNumber: "E2E-3",
                category: "Industrial Sensors",
                price: 500,
                quantity: 3,
                location: "Hingna MIDC"
            })
        });
        assert.equal(dupRes.status, 409);

        // Valid creation succeeds
        SparePart.create = async (doc) => ({ _id: PART_ID, ...doc });
        const okRes = await fetch(`${baseUrl}/api/parts`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                name: "Sensor",
                brand: "Omron",
                partNumber: "E2E-4",
                category: "Industrial Sensors",
                price: 500,
                quantity: 3,
                location: "Hingna MIDC"
            })
        });
        assert.equal(okRes.status, 201);
        const okBody = await okRes.json();
        assert.equal(okBody.sparePart.businessId, OWNED_BIZ_ID);
    });

    it("handles invalid ObjectId and duplicate-key errors on PUT/DELETE /api/parts/:id", async () => {
        mockActiveUser({ _id: SELLER_ID, role: "Seller", businessId: OWNED_BIZ_ID, isActive: true });
        const token = signToken(SELLER_ID, "Seller");

        const badPut = await fetch(`${baseUrl}/api/parts/not-an-objectid`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ price: 999 })
        });
        assert.equal(badPut.status, 400);

        const badDel = await fetch(`${baseUrl}/api/parts/not-an-objectid`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(badDel.status, 400);

        SparePart.findOneAndUpdate = async () => {
            const err = new Error("duplicate");
            err.code = 11000;
            err.keyPattern = { sellerId: 1, partNumber: 1 };
            throw err;
        };
        const dupPut = await fetch(`${baseUrl}/api/parts/${PART_ID}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ partNumber: "DUP-1" })
        });
        assert.equal(dupPut.status, 409);

        // Mongoose ValidationError maps to 400
        SparePart.findOneAndUpdate = async () => {
            const err = new Error("Validation failed");
            err.name = "ValidationError";
            err.errors = { category: { message: "Invalid category" } };
            throw err;
        };
        const valPut = await fetch(`${baseUrl}/api/parts/${PART_ID}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ category: "Unknown" })
        });
        assert.equal(valPut.status, 400);
    });

    // 8. Registration, login, unauthorized businessId & rate limiting
    it("prevents businessId hijacking on register and handles non-string login input", async () => {
        Business.findById = () => makeChainable({ _id: OTHER_BIZ_ID, ownerId: OTHER_USER_ID });
        const hijackRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                fullName: "Attacker",
                email: "attacker@example.com",
                password: "Password123!",
                phone: "9876543210",
                role: "Seller",
                businessId: OTHER_BIZ_ID
            })
        });
        assert.equal(hijackRes.status, 403);

        // Non-string email/password must return 400 (not 500)
        const nonStrRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: { $ne: "" }, password: 12345 })
        });
        assert.equal(nonStrRes.status, 400);

        // Valid login works with select("+password")
        const hash = await bcrypt.hash("Password123!", 4);
        User.findOne = () => makeChainable({
            _id: SELLER_ID,
            fullName: "Seller One",
            email: "seller@example.com",
            phone: "9876543210",
            role: "Seller",
            businessId: OWNED_BIZ_ID,
            isActive: true,
            password: hash
        });
        const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "seller@example.com", password: "Password123!" })
        });
        assert.equal(loginRes.status, 200);
        const loginBody = await loginRes.json();
        assert.equal(loginBody.success, true);
        assert.ok(typeof loginBody.token === "string");
        assert.equal(loginBody.user.password, undefined);

        // Verify /api/auth/me works
        mockActiveUser({
            _id: SELLER_ID,
            fullName: "Seller One",
            email: "seller@example.com",
            phone: "9876543210",
            role: "Seller",
            businessId: OWNED_BIZ_ID,
            isActive: true
        });
        const meRes = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${loginBody.token}` }
        });
        assert.equal(meRes.status, 200);
        const meBody = await meRes.json();
        assert.equal(meBody.success, true);
        assert.equal(meBody.user.email, "seller@example.com");

        // Valid registration succeeds and returns token + user without password
        User.findOne = () => makeChainable(null);
        User.create = async (doc) => ({ _id: BUYER_ID, ...doc });
        const regOk = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                fullName: "Buyer One",
                email: "buyer@example.com",
                password: "Password123!",
                phone: "9876543210",
                role: "Buyer"
            })
        });
        assert.equal(regOk.status, 201);
        const regOkBody = await regOk.json();
        assert.equal(regOkBody.success, true);
        assert.ok(typeof regOkBody.token === "string");
        assert.equal(regOkBody.user.password, undefined);

        // Auth rate limit triggers (max 5 configured for test; hits #5 and #6)
        await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "bad", password: "bad" })
        });
        const limitedRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "bad", password: "bad" })
        });
        assert.equal(limitedRes.status, 429);
    });

    // 9. Image upload middleware signature & multipart checks
    it("verifies image magic bytes and rejects fake image signatures and SVG uploads", async () => {
        const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
        const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
        const webpHeader = Buffer.from("RIFF\x00\x00\x00\x00WEBP", "binary");
        const fakeSvg = Buffer.from("<svg onload=alert(1)></svg>");

        assert.equal(hasValidImageSignature(pngHeader, "image/png"), true);
        assert.equal(hasValidImageSignature(jpegHeader, "image/jpeg"), true);
        assert.equal(hasValidImageSignature(webpHeader, "image/webp"), true);
        assert.equal(hasValidImageSignature(fakeSvg, "image/png"), false);
        assert.equal(hasValidImageSignature(pngHeader, "image/jpeg"), false);

        // Verify middleware chain rejects spoofed PNG and SVG via express router
        const express = require("express");
        const { errorHandler } = require("../middleware/errorMiddleware");
        const uploadApp = express();
        uploadApp.post("/upload", ...createImageUpload({ storageMode: "memory" }), (req, res) => {
            res.json({ success: true, mime: req.file.mimetype });
        });
        uploadApp.use(errorHandler);

        const uploadServer = await new Promise((resolve) => {
            const s = uploadApp.listen(0, "127.0.0.1", () => resolve(s));
        });
        const uploadUrl = `http://127.0.0.1:${uploadServer.address().port}/upload`;

        try {
            // SVG rejected
            const svgForm = new FormData();
            svgForm.append("image", new Blob([fakeSvg], { type: "image/svg+xml" }), "x.svg");
            const svgRes = await fetch(uploadUrl, { method: "POST", body: svgForm });
            assert.equal(svgRes.status, 400);

            // Fake PNG (wrong magic bytes) rejected
            const spoofForm = new FormData();
            spoofForm.append("image", new Blob([fakeSvg], { type: "image/png" }), "fake.png");
            const spoofRes = await fetch(uploadUrl, { method: "POST", body: spoofForm });
            assert.equal(spoofRes.status, 400);

            // Valid PNG accepted
            const validForm = new FormData();
            validForm.append("image", new Blob([pngHeader], { type: "image/png" }), "ok.png");
            const validRes = await fetch(uploadUrl, { method: "POST", body: validForm });
            assert.equal(validRes.status, 200);
        } finally {
            await new Promise((resolve) => uploadServer.close(resolve));
        }
    });
});
