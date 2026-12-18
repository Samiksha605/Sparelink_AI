const express = require("express");
const router = express.Router();

const {
    createSosRequest,
    listSosRequests,
    getSosById,
    cancelSosRequest,
    respondToSos,
    confirmResponseStock,
    acceptSosResponse
} = require("../controllers/sosController");
const { protect, authorize } = require("../middleware/authMiddleware");

router.post("/", protect, authorize("Buyer"), createSosRequest);
router.get("/", protect, listSosRequests);
router.get("/:id", protect, getSosById);
router.post("/:id/cancel", protect, authorize("Buyer"), cancelSosRequest);

// Supplier responses & physical stock confirmation
router.post("/:id/responses", protect, authorize("Seller"), respondToSos);
router.post(
    "/:id/responses/:responseId/confirm-stock",
    protect,
    authorize("Seller"),
    confirmResponseStock
);
router.post(
    "/:id/responses/:responseId/accept",
    protect,
    authorize("Buyer"),
    acceptSosResponse
);

module.exports = router;
