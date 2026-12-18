const { describe, it, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const TEST_JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/sparelink_test_features";
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.CORS_ORIGIN = "http://localhost:5173";
process.env.RATE_LIMIT_MAX = "1000";
process.env.AUTH_RATE_LIMIT_MAX = "100";
delete process.env.AI_SERVICE_URL;

const app = require("../app");
const User = require("../models/User");
const Business = require("../models/Business");
const SparePart = require("../models/SparePart");
const SosRequest = require("../models/SosRequest");
const SupplierResponse = require("../models/SupplierResponse");
const Reservation = require("../models/Reservation");
const Order = require("../models/Order");
const Notification = require("../models/Notification");
const BulkImportLog = require("../models/BulkImportLog");

const { evaluateSensorCompatibility } = require("../services/compatibilityService");
const { calculateDistanceKm } = require("../services/locationService");
const { calculateDowntimeCost } = require("../services/downtimeService");
const {
    parseCsvBuffer,
    parseXlsxBuffer,
    validateAndNormalizeRows,
    generateCsvTemplate,
    generateXlsxTemplate
} = require("../services/bulkImportService");
const { runWithTransaction } = require("../services/transactionService");

let server;
let baseUrl;

const SELLER_ID = new mongoose.Types.ObjectId().toString();
const SELLER2_ID = new mongoose.Types.ObjectId().toString();
const BUYER_ID = new mongoose.Types.ObjectId().toString();
const BIZ_ID = new mongoose.Types.ObjectId().toString();
const PART_ID = new mongoose.Types.ObjectId().toString();
const SOS_ID = new mongoose.Types.ObjectId().toString();
const RESP_ID = new mongoose.Types.ObjectId().toString();
const RES_ID = new mongoose.Types.ObjectId().toString();
const ORDER_ID = new mongoose.Types.ObjectId().toString();
const NOTIF_ID = new mongoose.Types.ObjectId().toString();

const signToken = (userId, role) =>
    jwt.sign({ userId, role }, TEST_JWT_SECRET, { algorithm: "HS256", expiresIn: "1h" });

const makeChainable = (resolvedValue) => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    session() { return this; },
    then(onFulfilled, onRejected) {
        return Promise.resolve(resolvedValue).then(onFulfilled, onRejected);
    }
});

const savedMethods = {};
const stashAndMock = (model, method, fn) => {
    const key = `${model.modelName}.${method}`;
    if (!(key in savedMethods)) {
        savedMethods[key] = [model, method, model[method]];
    }
    model[method] = fn;
};

const restoreAll = () => {
    for (const key of Object.keys(savedMethods)) {
        const [model, method, orig] = savedMethods[key];
        model[method] = orig;
        delete savedMethods[key];
    }
};

const mockUsers = (usersMap) => {
    stashAndMock(User, "findById", (id) => makeChainable(usersMap[id.toString()] || null));
};

const defaultUsers = {
    [SELLER_ID]: { _id: SELLER_ID, role: "Seller", businessId: BIZ_ID, isActive: true },
    [SELLER2_ID]: { _id: SELLER2_ID, role: "Seller", businessId: null, isActive: true },
    [BUYER_ID]: { _id: BUYER_ID, role: "Buyer", businessId: null, isActive: true }
};

describe("SpareLink Complete Backend Features", () => {
    before(async () => {
        await new Promise((resolve) => {
            server = app.listen(0, "127.0.0.1", resolve);
        });
        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    afterEach(() => {
        restoreAll();
    });

    // 1. Business Profiles & Location Services
    it("lists all 4 MIDC areas and calculates Haversine distances accurately", async () => {
        const res = await fetch(`${baseUrl}/api/businesses/areas`);
        assert.equal(res.status, 200);
        const body = await res.json();
        const names = body.areas.map((a) => a.name);
        assert.deepEqual(
            names.sort(),
            ["Butibori MIDC", "Hingna MIDC", "Kalmeshwar MIDC", "MIHAN"].sort()
        );

        const d = calculateDistanceKm([78.995, 21.1137], [78.997, 20.9225]);
        assert.ok(d > 15 && d < 30, `Expected ~21 km between Hingna and Butibori, got ${d}`);
    });

    it("registers a business with Factory/Supplier/Other validation and discovers nearby suppliers", async () => {
        mockUsers(defaultUsers);
        stashAndMock(Business, "findOne", () => makeChainable(null));
        stashAndMock(Business, "create", async (doc) => ({ _id: BIZ_ID, ...doc }));
        stashAndMock(User, "findByIdAndUpdate", async () => ({}));

        const badType = await fetch(`${baseUrl}/api/businesses`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({
                businessName: "Nagpur Spares",
                businessType: "Warehouse",
                contactPerson: "R. Sharma",
                email: "biz@example.com",
                phone: "9876543210",
                address: "Plot 10",
                industrialArea: "Hingna MIDC"
            })
        });
        assert.equal(badType.status, 400);

        const okBiz = await fetch(`${baseUrl}/api/businesses`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({
                businessName: "Nagpur Spares",
                businessType: "Supplier",
                contactPerson: "R. Sharma",
                email: "biz@example.com",
                phone: "9876543210",
                address: "Plot 10",
                industrialArea: "hingna"
            })
        });
        assert.equal(okBiz.status, 201);
        const okBody = await okBiz.json();
        assert.equal(okBody.business.industrialArea, "Hingna MIDC");
        assert.equal(okBody.coordinatesSource, "midc_hub_reference");

        // Nearby supplier discovery sorts by distanceKm
        stashAndMock(Business, "find", () => makeChainable([
            {
                _id: "b1",
                businessName: "Far Supplier",
                businessType: "Supplier",
                industrialArea: "Kalmeshwar MIDC",
                location: { type: "Point", coordinates: [78.9163, 21.2361] }
            },
            {
                _id: "b2",
                businessName: "Near Supplier",
                businessType: "Supplier",
                industrialArea: "Hingna MIDC",
                location: { type: "Point", coordinates: [78.995, 21.1137] }
            }
        ]));
        const discRes = await fetch(`${baseUrl}/api/businesses/discover?industrialArea=Hingna%20MIDC`);
        assert.equal(discRes.status, 200);
        const discBody = await discRes.json();
        assert.equal(discBody.suppliers[0].businessName, "Near Supplier");
        assert.equal(discBody.suppliers[0].distanceKm, 0);
        assert.ok(discBody.suppliers[1].distanceKm > 0);
    });

    // 2. 10-Parameter Inductive Sensor Compatibility Engine
    it("evaluates all 10 inductive sensor parameters accurately", () => {
        const baseSpec = {
            sensorType: "Inductive",
            voltageRange: "10-30V DC",
            outputType: "NPN",
            mountingDiameter: "M12",
            sensingDistance: "4mm",
            switchingMode: "NO",
            mountingStyle: "Flush",
            connectionType: "M12 Connector",
            ipRating: "IP67",
            switchingFrequency: "1000 Hz"
        };

        // Exact / exceeding -> Potential Match
        const match = evaluateSensorCompatibility(baseSpec, {
            ...baseSpec,
            mountingStyle: "Shielded",
            ipRating: "IP68",
            switchingFrequency: "1.5 kHz"
        });
        assert.equal(match.verdict, "Potential Match");
        assert.equal(match.summary.matchedCount, 10);
        assert.equal(match.summary.mismatchedCount, 0);
        assert.equal(match.score, 100);

        // Missing candidate params -> Verification Required
        const partial = { ...baseSpec };
        delete partial.ipRating;
        delete partial.switchingFrequency;
        const verify = evaluateSensorCompatibility(baseSpec, partial);
        assert.equal(verify.verdict, "Verification Required");
        assert.equal(verify.missing.filter((m) => m.side === "candidate").length, 2);

        // Critical mismatch (NPN vs PNP) -> Incompatible
        const bad = evaluateSensorCompatibility(baseSpec, {
            ...baseSpec,
            outputType: "PNP",
            mountingDiameter: "M18"
        });
        assert.equal(bad.verdict, "Incompatible");
        assert.equal(bad.summary.mismatchedCount, 2);
    });

    it("serves marketplace search/filter/sort/pagination, stock verification, and compatibility endpoint", async () => {
        mockUsers(defaultUsers);
        let capturedFilter;
        stashAndMock(SparePart, "find", (filter) => {
            capturedFilter = filter;
            return makeChainable([
                {
                    _id: PART_ID,
                    name: "Inductive Sensor M12",
                    brand: "Omron",
                    partNumber: "E2E-X4MD1",
                    category: "Industrial Sensors",
                    price: 1200,
                    quantity: 10,
                    reservedQuantity: 2
                }
            ]);
        });
        stashAndMock(SparePart, "countDocuments", async () => 1);

        const searchRes = await fetch(
            `${baseUrl}/api/parts?q=Omron&category=Industrial%20Sensors&industrialArea=Hingna%20MIDC&minPrice=500&maxPrice=2000&sort=price_asc&page=1&limit=10&verifiedOnly=true`
        );
        assert.equal(searchRes.status, 200);
        const searchBody = await searchRes.json();
        assert.equal(searchBody.total, 1);
        assert.equal(searchBody.page, 1);
        assert.equal(capturedFilter.industrialArea, "Hingna MIDC");
        assert.equal(capturedFilter.verificationStatus, "Verified");
        assert.deepEqual(capturedFilter.price, { $gte: 500, $lte: 2000 });

        // Guard against lowering quantity below reservedQuantity
        stashAndMock(SparePart, "findOneAndUpdate", async () => null);
        stashAndMock(SparePart, "findOne", () => makeChainable({ _id: PART_ID, reservedQuantity: 5 }));
        const lowerRes = await fetch(`${baseUrl}/api/parts/${PART_ID}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({ quantity: 2 })
        });
        assert.equal(lowerRes.status, 409);

        // Physical stock verification
        stashAndMock(SparePart, "findOne", () => makeChainable({ _id: PART_ID, quantity: 10, reservedQuantity: 2 }));
        stashAndMock(SparePart, "findOneAndUpdate", async (filter, update) => ({
            _id: PART_ID,
            quantity: update.$set.quantity,
            verificationStatus: update.$set.verificationStatus,
            stockVerifiedAt: update.$set.stockVerifiedAt
        }));
        const verifyRes = await fetch(`${baseUrl}/api/parts/${PART_ID}/verify-stock`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({ quantity: 8 })
        });
        assert.equal(verifyRes.status, 200);
        const verifyBody = await verifyRes.json();
        assert.equal(verifyBody.sparePart.verificationStatus, "Verified");
    });

    // 3. Emergency SOS, Multi-Supplier Responses & Physical Stock Confirmation
    it("supports SOS creation, multiple supplier responses, and stock confirmation", async () => {
        mockUsers(defaultUsers);
        stashAndMock(SosRequest, "create", async (doc) => ({ _id: SOS_ID, ...doc }));
        stashAndMock(Business, "find", () => makeChainable([{ ownerId: SELLER_ID }, { ownerId: SELLER2_ID }]));
        stashAndMock(Notification, "insertMany", async (docs) => docs.map((d, i) => ({ _id: `n${i}`, ...d })));

        const sosRes = await fetch(`${baseUrl}/api/sos`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(BUYER_ID, "Buyer")}`
            },
            body: JSON.stringify({
                title: "Line 2 sensor failure",
                partName: "M12 Inductive Sensor",
                category: "Industrial Sensors",
                quantityNeeded: 2,
                industrialArea: "Butibori MIDC",
                urgency: "Critical",
                downtimeCostPerHour: 15000
            })
        });
        assert.equal(sosRes.status, 201);

        // Seller cannot create SOS (Buyer only)
        const sellerSos = await fetch(`${baseUrl}/api/sos`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({
                title: "x", partName: "y", category: "Bearings", quantityNeeded: 1, industrialArea: "MIHAN"
            })
        });
        assert.equal(sellerSos.status, 403);

        // Two different suppliers respond to same SOS
        stashAndMock(SosRequest, "findById", () => makeChainable({
            _id: SOS_ID,
            buyerId: BUYER_ID,
            partName: "M12 Inductive Sensor",
            status: "Open",
            requiredSpecs: {}
        }));
        stashAndMock(SupplierResponse, "findOne", () => makeChainable(null));
        let createdCount = 0;
        stashAndMock(SupplierResponse, "create", async (doc) => {
            createdCount += 1;
            return { _id: `${RESP_ID.slice(0, -1)}${createdCount}`, ...doc };
        });
        stashAndMock(SupplierResponse, "countDocuments", async () => createdCount);
        stashAndMock(SosRequest, "findByIdAndUpdate", async () => ({}));
        stashAndMock(Notification, "create", async (doc) => ({ _id: NOTIF_ID, ...doc }));

        for (const sId of [SELLER_ID, SELLER2_ID]) {
            const r = await fetch(`${baseUrl}/api/sos/${SOS_ID}/responses`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${signToken(sId, "Seller")}`
                },
                body: JSON.stringify({
                    quotedPrice: sId === SELLER_ID ? 1100 : 1250,
                    availableQuantity: 4,
                    estimatedEtaMinutes: 45,
                    physicalStockConfirmed: sId === SELLER_ID
                })
            });
            assert.equal(r.status, 201);
        }
        assert.equal(createdCount, 2);

        // Confirm physical stock explicitly
        stashAndMock(SupplierResponse, "findOneAndUpdate", async (f, u) => ({
            _id: RESP_ID,
            sosRequestId: SOS_ID,
            supplierId: SELLER2_ID,
            availableQuantity: 4,
            ...u.$set
        }));
        const confRes = await fetch(`${baseUrl}/api/sos/${SOS_ID}/responses/${RESP_ID}/confirm-stock`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER2_ID, "Seller")}`
            },
            body: JSON.stringify({ availableQuantity: 4 })
        });
        assert.equal(confRes.status, 200);
        const confBody = await confRes.json();
        assert.equal(confBody.response.physicalStockConfirmed, true);
    });

    // 4. Reservations, Overselling Prevention, Idempotency & Orders
    it("prevents overselling, handles idempotent reservations, and enforces order state transitions", async () => {
        mockUsers(defaultUsers);
        stashAndMock(mongoose, "startSession", async () => { throw new Error("standalone"); });
        stashAndMock(Reservation, "find", () => makeChainable([]));
        stashAndMock(Reservation, "findOne", () => makeChainable(null));

        // Overselling blocked with 409
        stashAndMock(SparePart, "findOneAndUpdate", async () => null);
        stashAndMock(SparePart, "findById", () => makeChainable({
            _id: PART_ID, isActive: true, quantity: 5, reservedQuantity: 4
        }));

        const oversellRes = await fetch(`${baseUrl}/api/reservations`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(BUYER_ID, "Buyer")}`
            },
            body: JSON.stringify({ sparePartId: PART_ID, quantity: 3 })
        });
        assert.equal(oversellRes.status, 409);

        // Duplicate idempotencyKey returns existing reservation (deduplicated: true)
        stashAndMock(Reservation, "findOne", () => makeChainable({
            _id: RES_ID, buyerId: BUYER_ID, idempotencyKey: "req-123", status: "Active", quantity: 1
        }));
        const dupRes = await fetch(`${baseUrl}/api/reservations`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(BUYER_ID, "Buyer")}`
            },
            body: JSON.stringify({ sparePartId: PART_ID, quantity: 1, idempotencyKey: "req-123" })
        });
        assert.equal(dupRes.status, 200);
        const dupBody = await dupRes.json();
        assert.equal(dupBody.deduplicated, true);

        // Order fulfilment transition: Pending -> Delivered directly must fail (409)
        stashAndMock(Order, "findById", () => makeChainable({
            _id: ORDER_ID,
            orderNumber: "SL-20261218-ABCDEF",
            buyerId: BUYER_ID,
            sellerId: SELLER_ID,
            sparePartId: PART_ID,
            quantity: 2,
            status: "Pending",
            stockDeducted: false,
            stockReservedForOrder: true
        }));
        const invalidTrans = await fetch(`${baseUrl}/api/orders/${ORDER_ID}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({ status: "Delivered" })
        });
        assert.equal(invalidTrans.status, 409);

        // Valid transition Pending -> Confirmed succeeds
        stashAndMock(Order, "findOneAndUpdate", async (f, u) => ({
            _id: ORDER_ID,
            orderNumber: "SL-20261218-ABCDEF",
            buyerId: BUYER_ID,
            sellerId: SELLER_ID,
            status: u.$set.status
        }));
        stashAndMock(Notification, "create", async (doc) => ({ _id: NOTIF_ID, ...doc }));
        const validTrans = await fetch(`${baseUrl}/api/orders/${ORDER_ID}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({ status: "Confirmed" })
        });
        assert.equal(validTrans.status, 200);

        // Fulfilment deducts physical stock once when transitioning Confirmed -> Dispatched
        stashAndMock(Order, "findById", () => makeChainable({
            _id: ORDER_ID,
            orderNumber: "SL-20261218-ABCDEF",
            buyerId: BUYER_ID,
            sellerId: SELLER_ID,
            sparePartId: PART_ID,
            quantity: 2,
            status: "Confirmed",
            stockDeducted: false,
            stockReservedForOrder: true
        }));
        let stockUpdateArgs = null;
        stashAndMock(SparePart, "findOneAndUpdate", async (filter, update) => {
            stockUpdateArgs = { filter, update };
            return { _id: PART_ID, quantity: 8, reservedQuantity: 0 };
        });
        const dispatchRes = await fetch(`${baseUrl}/api/orders/${ORDER_ID}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}`
            },
            body: JSON.stringify({ status: "Dispatched" })
        });
        assert.equal(dispatchRes.status, 200);
        assert.deepEqual(stockUpdateArgs.update.$inc, { quantity: -2, reservedQuantity: -2 });

        // Standalone transaction fallback helper works
        const fallback = await runWithTransaction(async (session) => {
            assert.equal(session, null);
            return "ok";
        });
        assert.equal(fallback.transactionMode, "atomic_fallback");
        assert.equal(fallback.result, "ok");
    });

    // 5. Notifications API
    it("lists notifications with unreadCount and marks read/read-all", async () => {
        mockUsers(defaultUsers);
        stashAndMock(Notification, "find", () => makeChainable([
            { _id: NOTIF_ID, title: "SOS Alert", isRead: false }
        ]));
        stashAndMock(Notification, "countDocuments", async (f) => (f.isRead === false ? 1 : 1));

        const listRes = await fetch(`${baseUrl}/api/notifications`, {
            headers: { Authorization: `Bearer ${signToken(BUYER_ID, "Buyer")}` }
        });
        assert.equal(listRes.status, 200);
        const listBody = await listRes.json();
        assert.equal(listBody.unreadCount, 1);

        stashAndMock(Notification, "findOneAndUpdate", async () => ({ _id: NOTIF_ID, isRead: true }));
        const readRes = await fetch(`${baseUrl}/api/notifications/${NOTIF_ID}/read`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${signToken(BUYER_ID, "Buyer")}` }
        });
        assert.equal(readRes.status, 200);
        assert.equal((await readRes.json()).notification.isRead, true);

        stashAndMock(Notification, "updateMany", async () => ({ modifiedCount: 3 }));
        const allRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${signToken(BUYER_ID, "Buyer")}` }
        });
        assert.equal(allRes.status, 200);
        assert.equal((await allRes.json()).updatedCount, 3);
    });

    // 6. Bulk CSV & Excel Import (preview, commit, duplicates, errors, templates)
    it("parses CSV & XLSX templates, previews imports, and flags duplicates/invalid rows", async () => {
        const csvTemplate = generateCsvTemplate();
        const csvRows = parseCsvBuffer(Buffer.from(csvTemplate));
        assert.equal(csvRows.length, 1);
        assert.equal(csvRows[0].partNumber, "E2E-X5ME1");

        const xlsxBuf = await generateXlsxTemplate();
        const xlsxRows = await parseXlsxBuffer(xlsxBuf);
        assert.equal(xlsxRows.length, 1);
        assert.equal(xlsxRows[0].partNumber, "E2E-X5ME1");

        const mixedRows = [
            { ...csvRows[0] }, // valid
            { ...csvRows[0] }, // duplicate in file
            { ...csvRows[0], partNumber: "DB-DUP" }, // duplicate in DB
            { name: "Bad", brand: "", partNumber: "BAD-1", category: "Invalid", price: "-5", quantity: "1.5", location: "MIHAN" }
        ];
        const report = validateAndNormalizeRows(mixedRows, new Set(["db-dup"]));
        assert.equal(report.validRows.length, 1);
        assert.equal(report.duplicateRows.length, 2);
        assert.equal(report.invalidRows.length, 1);

        // Test HTTP preview endpoint
        mockUsers(defaultUsers);
        stashAndMock(SparePart, "find", () => makeChainable([{ partNumber: "E2E-EXISTING" }]));
        stashAndMock(BulkImportLog, "create", async (doc) => ({ _id: "log1", ...doc }));

        const form = new FormData();
        form.append("file", new Blob([csvTemplate], { type: "text/csv" }), "parts.csv");
        const previewRes = await fetch(`${baseUrl}/api/parts/bulk-upload?mode=preview`, {
            method: "POST",
            headers: { Authorization: `Bearer ${signToken(SELLER_ID, "Seller")}` },
            body: form
        });
        assert.equal(previewRes.status, 200);
        const previewBody = await previewRes.json();
        assert.equal(previewBody.mode, "preview");
        assert.equal(previewBody.summary.validRows, 1);
        assert.equal(previewBody.summary.insertedCount, 0);
    });

    // 7. Downtime Calculator & AI Contract (no fake AI responses!)
    it("calculates downtime costs and savings transparently", async () => {
        const direct = calculateDowntimeCost({
            downtimeHours: 4,
            hourlyProductionLoss: 10000,
            idleLaborCostPerHour: 2000,
            slaPenaltyPerHour: 3000,
            estimatedScrapCost: 5000,
            standardLeadTimeHours: 24,
            spareLinkLeadTimeHours: 2,
            emergencyPremiumCost: 4000
        });
        assert.equal(direct.breakdown.hourlyBurnRate, 15000);
        assert.equal(direct.breakdown.totalDowntimeCost, 65000);
        assert.equal(direct.comparison.hoursSaved, 22);
        assert.equal(direct.comparison.grossSavings, 330000);
        assert.equal(direct.comparison.netSavings, 326000);

        const res = await fetch(`${baseUrl}/api/tools/downtime-calculator`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                downtimeMinutes: 120,
                hourlyProductionLoss: 5000
            })
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.breakdown.totalDowntimeCost, 10000);
    });

    it("exposes AI contract status and returns 503 (never fabricated) when AI_SERVICE_URL is unset", async () => {
        mockUsers(defaultUsers);
        const statusRes = await fetch(`${baseUrl}/api/ai/status`);
        assert.equal(statusRes.status, 200);
        const statusBody = await statusRes.json();
        assert.equal(statusBody.ai.configured, false);
        assert.equal(statusBody.ai.status, "not_configured");
        assert.equal(statusBody.ai.contract.expectedResponse.sensorSpecs.length, 10);

        const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
        const form = new FormData();
        form.append("image", new Blob([pngHeader], { type: "image/png" }), "sensor.png");

        const idRes = await fetch(`${baseUrl}/api/ai/identify`, {
            method: "POST",
            headers: { Authorization: `Bearer ${signToken(BUYER_ID, "Buyer")}` },
            body: form
        });
        assert.equal(idRes.status, 503);
        const idBody = await idRes.json();
        assert.equal(idBody.success, false);
    });
});
