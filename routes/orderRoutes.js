const express = require("express");
const router = express.Router();

const {
    createOrder,
    listOrders,
    getOrderById,
    updateOrderStatus
} = require("../controllers/reservationOrderController");
const { protect, authorize } = require("../middleware/authMiddleware");

router.post("/", protect, authorize("Buyer"), createOrder);
router.get("/", protect, listOrders);
router.get("/:id", protect, getOrderById);
router.patch("/:id/status", protect, updateOrderStatus);

module.exports = router;
