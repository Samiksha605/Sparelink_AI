const express = require("express");
const router = express.Router();

const {
    createReservation,
    listReservations,
    getReservationById,
    releaseReservation
} = require("../controllers/reservationOrderController");
const { protect, authorize } = require("../middleware/authMiddleware");

router.post("/", protect, authorize("Buyer"), createReservation);
router.get("/", protect, listReservations);
router.get("/:id", protect, getReservationById);
router.post("/:id/release", protect, releaseReservation);

module.exports = router;
