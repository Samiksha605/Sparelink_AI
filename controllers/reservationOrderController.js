const crypto = require("crypto");
const SparePart = require("../models/SparePart");
const Reservation = require("../models/Reservation");
const Order = require("../models/Order");
const { getEnvConfig } = require("../config/env");
const { ALLOWED_ORDER_TRANSITIONS, ORDER_STATUSES } = require("../config/constants");
const {
    isValidObjectId,
    isNonEmptyString,
    parseStrictNonNegativeInteger
} = require("../utils/validation");
const { runWithTransaction } = require("../services/transactionService");
const { createAndEmitNotification } = require("../services/notificationService");

const parsePositiveInt = (val) => {
    const parsed = parseStrictNonNegativeInteger(val);
    return parsed !== null && parsed >= 1 ? parsed : null;
};

const generateOrderNumber = () => {
    const d = new Date();
    const datePart = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `SL-${datePart}-${rand}`;
};

const getReservationTtlMinutes = () => {
    const raw = getEnvConfig().reservationTtlMinutes;
    return Number.isInteger(raw) && raw >= 1 && raw <= 1440 ? raw : 30;
};

/**
 * Releases expired Active reservations atomically and restores available stock.
 */
const expireStaleReservations = async () => {
    const expiredCandidates = await Reservation.find({
        status: "Active",
        expiresAt: { $lte: new Date() }
    }).limit(100);

    let expiredCount = 0;

    for (const candidate of expiredCandidates) {
        const transitioned = await Reservation.findOneAndUpdate(
            { _id: candidate._id, status: "Active", expiresAt: { $lte: new Date() } },
            { $set: { status: "Expired", releasedAt: new Date() } },
            { returnDocument: "after" }
        );

        if (!transitioned) {
            continue;
        }

        await SparePart.findOneAndUpdate(
            { _id: transitioned.sparePartId, reservedQuantity: { $gte: transitioned.quantity } },
            { $inc: { reservedQuantity: -transitioned.quantity } }
        );

        expiredCount += 1;

        try {
            await createAndEmitNotification({
                recipientId: transitioned.buyerId,
                type: "RESERVATION_EXPIRED",
                title: "Stock reservation expired",
                message: `Your reservation for ${transitioned.quantity} unit(s) expired and stock was released.`,
                data: { reservationId: transitioned._id, sparePartId: transitioned.sparePartId }
            });
        } catch {
            // Notification errors must not abort expiry cleanup
        }
    }

    return expiredCount;
};

// POST /api/reservations
const createReservation = async (req, res, next) => {
    try {
        await expireStaleReservations();

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const { sparePartId, quantity, idempotencyKey, ttlMinutes, notes } = body;

        if (!isValidObjectId(sparePartId)) {
            return res.status(400).json({
                success: false,
                message: "Valid sparePartId is required"
            });
        }

        const qty = parsePositiveInt(quantity);
        if (qty === null) {
            return res.status(400).json({
                success: false,
                message: "quantity must be a positive integer"
            });
        }

        const normalizedIdempotencyKey = isNonEmptyString(idempotencyKey)
            ? idempotencyKey.trim()
            : undefined;

        // Prevent duplicate reservation retries
        if (normalizedIdempotencyKey) {
            const existing = await Reservation.findOne({
                buyerId: req.user.userId,
                idempotencyKey: normalizedIdempotencyKey
            });
            if (existing) {
                return res.status(200).json({
                    success: true,
                    message: "Duplicate request returned existing reservation",
                    deduplicated: true,
                    reservation: existing
                });
            }
        }

        const ttl = ttlMinutes !== undefined ? parsePositiveInt(ttlMinutes) : getReservationTtlMinutes();
        if (ttl === null || ttl > 1440) {
            return res.status(400).json({
                success: false,
                message: "ttlMinutes must be an integer between 1 and 1440"
            });
        }

        const { result, transactionMode } = await runWithTransaction(async (session) => {
            const opts = session ? { session } : {};

            // Atomic overselling guard: only reserve if (quantity - reservedQuantity) >= qty
            const reservedPart = await SparePart.findOneAndUpdate(
                {
                    _id: sparePartId,
                    isActive: true,
                    $expr: {
                        $gte: [
                            { $subtract: ["$quantity", { $ifNull: ["$reservedQuantity", 0] }] },
                            qty
                        ]
                    }
                },
                { $inc: { reservedQuantity: qty } },
                { returnDocument: "after", ...opts }
            );

            if (!reservedPart) {
                const exists = await SparePart.findById(sparePartId)
                    .select("isActive quantity reservedQuantity")
                    .session(session || null);
                if (!exists || !exists.isActive) {
                    return { status: 404, message: "Active spare part not found" };
                }
                const available = Math.max(0, exists.quantity - (exists.reservedQuantity || 0));
                return {
                    status: 409,
                    message: `Insufficient available stock. Available: ${available}, requested: ${qty}`
                };
            }

            const [reservation] = await Reservation.create(
                [
                    {
                        buyerId: req.user.userId,
                        sellerId: reservedPart.sellerId,
                        sparePartId: reservedPart._id,
                        idempotencyKey: normalizedIdempotencyKey,
                        quantity: qty,
                        unitPrice: reservedPart.price,
                        totalAmount: reservedPart.price * qty,
                        status: "Active",
                        expiresAt: new Date(Date.now() + ttl * 60 * 1000),
                        notes: isNonEmptyString(notes) ? notes.trim() : ""
                    }
                ],
                opts
            );

            return {
                status: 201,
                reservation,
                part: reservedPart
            };
        });

        if (result.status !== 201) {
            return res.status(result.status).json({
                success: false,
                message: result.message
            });
        }

        await createAndEmitNotification({
            recipientId: result.part.sellerId,
            type: "RESERVATION_CREATED",
            title: "New stock reservation",
            message: `${qty} unit(s) of ${result.part.name} (${result.part.partNumber}) reserved`,
            data: {
                reservationId: result.reservation._id,
                sparePartId: result.part._id,
                quantity: qty
            }
        });

        const availableLeft = Math.max(0, result.part.quantity - (result.part.reservedQuantity || 0));
        if (availableLeft <= (result.part.lowStockThreshold ?? 5)) {
            await createAndEmitNotification({
                recipientId: result.part.sellerId,
                type: "LOW_STOCK",
                title: `Low stock alert: ${result.part.name}`,
                message: `Only ${availableLeft} unit(s) available after reservation.`,
                data: { sparePartId: result.part._id, availableQuantity: availableLeft }
            });
        }

        return res.status(201).json({
            success: true,
            message: "Stock reserved successfully",
            transactionMode,
            reservation: result.reservation
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/reservations
const listReservations = async (req, res, next) => {
    try {
        await expireStaleReservations();

        const filter = req.user.role === "Seller"
            ? { sellerId: req.user.userId }
            : { buyerId: req.user.userId };

        if (isNonEmptyString(req.query.status)) {
            filter.status = req.query.status.trim();
        }

        const reservations = await Reservation.find(filter)
            .populate("sparePartId", "name brand partNumber price image")
            .sort({ createdAt: -1 })
            .limit(100);

        return res.status(200).json({
            success: true,
            count: reservations.length,
            reservations
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/reservations/:id
const getReservationById = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid reservation ID" });
        }

        const reservation = await Reservation.findById(req.params.id)
            .populate("sparePartId", "name brand partNumber price quantity reservedQuantity");

        if (!reservation) {
            return res.status(404).json({ success: false, message: "Reservation not found" });
        }

        const isParticipant =
            reservation.buyerId.toString() === req.user.userId ||
            reservation.sellerId.toString() === req.user.userId;

        if (!isParticipant) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view this reservation"
            });
        }

        return res.status(200).json({
            success: true,
            reservation
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/reservations/:id/release
const releaseReservation = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid reservation ID" });
        }

        const { result, transactionMode } = await runWithTransaction(async (session) => {
            const opts = session ? { session } : {};

            const reservation = await Reservation.findOneAndUpdate(
                {
                    _id: req.params.id,
                    status: "Active",
                    $or: [
                        { buyerId: req.user.userId },
                        { sellerId: req.user.userId }
                    ]
                },
                { $set: { status: "Released", releasedAt: new Date() } },
                { returnDocument: "after", ...opts }
            );

            if (!reservation) {
                return {
                    status: 404,
                    message: "Active reservation not found in your account"
                };
            }

            await SparePart.findOneAndUpdate(
                { _id: reservation.sparePartId, reservedQuantity: { $gte: reservation.quantity } },
                { $inc: { reservedQuantity: -reservation.quantity } },
                opts
            );

            return { status: 200, reservation };
        });

        if (result.status !== 200) {
            return res.status(result.status).json({
                success: false,
                message: result.message
            });
        }

        const notifyUserId = result.reservation.buyerId.toString() === req.user.userId
            ? result.reservation.sellerId
            : result.reservation.buyerId;

        await createAndEmitNotification({
            recipientId: notifyUserId,
            type: "RESERVATION_RELEASED",
            title: "Stock reservation released",
            message: `Reservation for ${result.reservation.quantity} unit(s) was released.`,
            data: { reservationId: result.reservation._id }
        });

        return res.status(200).json({
            success: true,
            message: "Reservation released and stock restored",
            transactionMode,
            reservation: result.reservation
        });
    } catch (error) {
        return next(error);
    }
};

// POST /api/orders
const createOrder = async (req, res, next) => {
    try {
        await expireStaleReservations();

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const { reservationId, sparePartId, quantity, deliveryAddress, notes } = body;

        const { result, transactionMode } = await runWithTransaction(async (session) => {
            const opts = session ? { session } : {};

            if (reservationId !== undefined && reservationId !== null && reservationId !== "") {
                if (!isValidObjectId(reservationId)) {
                    return { status: 400, message: "Invalid reservationId format" };
                }

                const reservation = await Reservation.findOneAndUpdate(
                    {
                        _id: reservationId,
                        buyerId: req.user.userId,
                        status: "Active",
                        expiresAt: { $gt: new Date() }
                    },
                    { $set: { status: "Converted" } },
                    { returnDocument: "after", ...opts }
                );

                if (!reservation) {
                    return {
                        status: 404,
                        message: "Active, non-expired reservation not found in your account"
                    };
                }

                const part = await SparePart.findById(reservation.sparePartId)
                    .select("businessId name partNumber")
                    .session(session || null);

                const [order] = await Order.create(
                    [
                        {
                            orderNumber: generateOrderNumber(),
                            buyerId: req.user.userId,
                            sellerId: reservation.sellerId,
                            businessId: part ? part.businessId : null,
                            sparePartId: reservation.sparePartId,
                            reservationId: reservation._id,
                            sosRequestId: reservation.sosRequestId || null,
                            responseId: reservation.responseId || null,
                            quantity: reservation.quantity,
                            unitPrice: reservation.unitPrice,
                            totalAmount: reservation.totalAmount,
                            status: "Pending",
                            stockDeducted: false,
                            stockReservedForOrder: true,
                            deliveryAddress: isNonEmptyString(deliveryAddress) ? deliveryAddress.trim() : "",
                            notes: isNonEmptyString(notes) ? notes.trim() : "",
                            statusHistory: [
                                {
                                    status: "Pending",
                                    changedBy: req.user.userId,
                                    note: "Order created from active reservation"
                                }
                            ]
                        }
                    ],
                    opts
                );

                await Reservation.findByIdAndUpdate(
                    reservation._id,
                    { $set: { convertedOrderId: order._id } },
                    opts
                );

                return { status: 201, order, partName: part ? part.name : "Spare part" };
            }

            // Direct order without prior reservation: reserve stock atomically
            if (!isValidObjectId(sparePartId)) {
                return { status: 400, message: "Provide a valid reservationId or sparePartId" };
            }

            const qty = parsePositiveInt(quantity);
            if (qty === null) {
                return { status: 400, message: "quantity must be a positive integer" };
            }

            const part = await SparePart.findOneAndUpdate(
                {
                    _id: sparePartId,
                    isActive: true,
                    $expr: {
                        $gte: [
                            { $subtract: ["$quantity", { $ifNull: ["$reservedQuantity", 0] }] },
                            qty
                        ]
                    }
                },
                { $inc: { reservedQuantity: qty } },
                { returnDocument: "after", ...opts }
            );

            if (!part) {
                const exists = await SparePart.findById(sparePartId)
                    .select("isActive quantity reservedQuantity")
                    .session(session || null);
                if (!exists || !exists.isActive) {
                    return { status: 404, message: "Active spare part not found" };
                }
                const available = Math.max(0, exists.quantity - (exists.reservedQuantity || 0));
                return {
                    status: 409,
                    message: `Insufficient available stock. Available: ${available}, requested: ${qty}`
                };
            }

            const [order] = await Order.create(
                [
                    {
                        orderNumber: generateOrderNumber(),
                        buyerId: req.user.userId,
                        sellerId: part.sellerId,
                        businessId: part.businessId || null,
                        sparePartId: part._id,
                        quantity: qty,
                        unitPrice: part.price,
                        totalAmount: part.price * qty,
                        status: "Pending",
                        stockDeducted: false,
                        stockReservedForOrder: true,
                        deliveryAddress: isNonEmptyString(deliveryAddress) ? deliveryAddress.trim() : "",
                        notes: isNonEmptyString(notes) ? notes.trim() : "",
                        statusHistory: [
                            {
                                status: "Pending",
                                changedBy: req.user.userId,
                                note: "Direct order created"
                            }
                        ]
                    }
                ],
                opts
            );

            return { status: 201, order, partName: part.name };
        });

        if (result.status !== 201) {
            return res.status(result.status).json({
                success: false,
                message: result.message
            });
        }

        await createAndEmitNotification({
            recipientId: result.order.sellerId,
            type: "ORDER_CREATED",
            title: `New order ${result.order.orderNumber}`,
            message: `${result.order.quantity} unit(s) of ${result.partName} ordered`,
            data: { orderId: result.order._id, orderNumber: result.order.orderNumber }
        });

        return res.status(201).json({
            success: true,
            message: "Order created successfully",
            transactionMode,
            order: result.order
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/orders
const listOrders = async (req, res, next) => {
    try {
        const filter = req.user.role === "Seller"
            ? { sellerId: req.user.userId }
            : { buyerId: req.user.userId };

        if (isNonEmptyString(req.query.status) && ORDER_STATUSES.includes(req.query.status.trim())) {
            filter.status = req.query.status.trim();
        }

        const orders = await Order.find(filter)
            .populate("sparePartId", "name brand partNumber image")
            .sort({ createdAt: -1 })
            .limit(100);

        return res.status(200).json({
            success: true,
            count: orders.length,
            orders
        });
    } catch (error) {
        return next(error);
    }
};

// GET /api/orders/:id
const getOrderById = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid order ID" });
        }

        const order = await Order.findById(req.params.id)
            .populate("sparePartId", "name brand partNumber image price")
            .populate("businessId", "businessName industrialArea");

        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const isParticipant =
            order.buyerId.toString() === req.user.userId ||
            order.sellerId.toString() === req.user.userId;

        if (!isParticipant) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view this order"
            });
        }

        return res.status(200).json({
            success: true,
            order
        });
    } catch (error) {
        return next(error);
    }
};

// PATCH /api/orders/:id/status
const updateOrderStatus = async (req, res, next) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid order ID" });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const nextStatus = isNonEmptyString(body.status) ? body.status.trim() : "";
        const note = isNonEmptyString(body.note) ? body.note.trim() : "";

        if (!ORDER_STATUSES.includes(nextStatus)) {
            return res.status(400).json({
                success: false,
                message: `status must be one of: ${ORDER_STATUSES.join(", ")}`
            });
        }

        const { result, transactionMode } = await runWithTransaction(async (session) => {
            const opts = session ? { session } : {};

            const order = await Order.findById(req.params.id).session(session || null);
            if (!order) {
                return { status: 404, message: "Order not found" };
            }

            const isBuyer = order.buyerId.toString() === req.user.userId;
            const isSeller = order.sellerId.toString() === req.user.userId;

            if (!isBuyer && !isSeller) {
                return { status: 403, message: "You are not authorized to update this order" };
            }

            if (nextStatus !== "Cancelled" && !isSeller) {
                return { status: 403, message: "Only the seller can advance order fulfilment status" };
            }

            const allowedNext = ALLOWED_ORDER_TRANSITIONS[order.status] || [];
            if (!allowedNext.includes(nextStatus)) {
                return {
                    status: 409,
                    message: `Cannot transition order from '${order.status}' to '${nextStatus}'`
                };
            }

            const setFields = { status: nextStatus };

            // Deduct physical stock atomically upon Dispatch/Delivery (once only)
            if ((nextStatus === "Dispatched" || nextStatus === "Delivered") && !order.stockDeducted) {
                const incUpdate = order.stockReservedForOrder
                    ? { quantity: -order.quantity, reservedQuantity: -order.quantity }
                    : { quantity: -order.quantity };

                const guard = order.stockReservedForOrder
                    ? {
                        _id: order.sparePartId,
                        quantity: { $gte: order.quantity },
                        reservedQuantity: { $gte: order.quantity }
                    }
                    : {
                        _id: order.sparePartId,
                        quantity: { $gte: order.quantity }
                    };

                const deductedPart = await SparePart.findOneAndUpdate(
                    guard,
                    { $inc: incUpdate },
                    { returnDocument: "after", ...opts }
                );

                if (!deductedPart) {
                    return {
                        status: 409,
                        message: "Cannot fulfil order due to insufficient physical inventory"
                    };
                }

                setFields.stockDeducted = true;
                setFields.stockReservedForOrder = false;
            }

            if (nextStatus === "Delivered") {
                setFields.fulfilledAt = new Date();
            }

            // Restore held or deducted stock on cancellation (idempotent)
            if (nextStatus === "Cancelled") {
                setFields.cancelledAt = new Date();
                setFields.cancellationReason = note || "Cancelled by user";

                if (order.stockReservedForOrder && !order.stockDeducted) {
                    await SparePart.findOneAndUpdate(
                        { _id: order.sparePartId, reservedQuantity: { $gte: order.quantity } },
                        { $inc: { reservedQuantity: -order.quantity } },
                        opts
                    );
                    setFields.stockReservedForOrder = false;
                } else if (order.stockDeducted) {
                    await SparePart.findOneAndUpdate(
                        { _id: order.sparePartId },
                        { $inc: { quantity: order.quantity } },
                        opts
                    );
                    setFields.stockDeducted = false;
                }
            }

            const updatedOrder = await Order.findOneAndUpdate(
                { _id: order._id, status: order.status },
                {
                    $set: setFields,
                    $push: {
                        statusHistory: {
                            status: nextStatus,
                            changedBy: req.user.userId,
                            note: note || `Status changed to ${nextStatus}`,
                            at: new Date()
                        }
                    }
                },
                { returnDocument: "after", ...opts }
            );

            if (!updatedOrder) {
                // Compensate stock change when running outside a MongoDB transaction
                if (!session && setFields.stockDeducted && !order.stockDeducted) {
                    const rollbackInc = order.stockReservedForOrder
                        ? { quantity: order.quantity, reservedQuantity: order.quantity }
                        : { quantity: order.quantity };
                    await SparePart.findByIdAndUpdate(order.sparePartId, { $inc: rollbackInc });
                } else if (!session && nextStatus === "Cancelled") {
                    if (order.stockReservedForOrder && !order.stockDeducted) {
                        await SparePart.findByIdAndUpdate(order.sparePartId, { $inc: { reservedQuantity: order.quantity } });
                    } else if (order.stockDeducted) {
                        await SparePart.findByIdAndUpdate(order.sparePartId, { $inc: { quantity: -order.quantity } });
                    }
                }
                return { status: 409, message: "Order status changed concurrently; please retry" };
            }

            return { status: 200, order: updatedOrder, isSeller };
        });

        if (result.status !== 200) {
            return res.status(result.status).json({
                success: false,
                message: result.message
            });
        }

        const recipientId = result.isSeller ? result.order.buyerId : result.order.sellerId;
        const notifType = nextStatus === "Cancelled"
            ? "ORDER_CANCELLED"
            : nextStatus === "Delivered"
                ? "ORDER_DELIVERED"
                : "ORDER_UPDATED";

        await createAndEmitNotification({
            recipientId,
            type: notifType,
            title: `Order ${result.order.orderNumber}: ${nextStatus}`,
            message: note || `Order status updated to ${nextStatus}`,
            data: { orderId: result.order._id, status: nextStatus }
        });

        return res.status(200).json({
            success: true,
            message: `Order status updated to ${nextStatus}`,
            transactionMode,
            order: result.order
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    expireStaleReservations,
    createReservation,
    listReservations,
    getReservationById,
    releaseReservation,
    createOrder,
    listOrders,
    getOrderById,
    updateOrderStatus
};
