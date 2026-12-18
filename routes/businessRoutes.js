const express = require("express");
const router = express.Router();

const {
    getIndustrialAreas,
    registerBusiness,
    getMyBusiness,
    listBusinesses,
    discoverNearbySuppliers,
    getBusinessById,
    updateBusiness,
    deleteBusiness
} = require("../controllers/businessController");
const { protect } = require("../middleware/authMiddleware");

// Static routes before :id
router.get("/areas", getIndustrialAreas);
router.get("/discover", discoverNearbySuppliers);
router.get("/mine", protect, getMyBusiness);

// Directory and CRUD
router.get("/", listBusinesses);
router.post("/", protect, registerBusiness);
router.get("/:id", getBusinessById);
router.put("/:id", protect, updateBusiness);
router.delete("/:id", protect, deleteBusiness);

module.exports = router;
