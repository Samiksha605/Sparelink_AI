const express = require("express");
const router = express.Router();

const {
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
} = require("../controllers/sparePartController");
const {
    downloadImportTemplate,
    bulkUploadInventory,
    getImportHistory
} = require("../controllers/bulkImportController");

const { protect, authorize } = require("../middleware/authMiddleware");
const { uploadPartImage, uploadBulkFile } = require("../middleware/uploadMiddleware");

// Static routes before :id
router.get("/", getAllSpareParts);
router.get("/mine", protect, authorize("Seller"), getMySpareParts);
router.get("/bulk-template", downloadImportTemplate);
router.get("/bulk-history", protect, authorize("Seller"), getImportHistory);
router.post("/bulk-upload", protect, authorize("Seller"), uploadBulkFile, bulkUploadInventory);
router.post("/compatibility/check", checkCompatibility);
router.post("/compatibility/match", matchCompatibleParts);

// CRUD and seller actions
router.get("/:id", getSparePartById);
router.post("/", protect, authorize("Seller"), addSparePart);
router.put("/:id", protect, authorize("Seller"), updateSparePart);
router.delete("/:id", protect, authorize("Seller"), deleteSparePart);
router.post("/:id/reactivate", protect, authorize("Seller"), reactivateSparePart);
router.post("/:id/image", protect, authorize("Seller"), uploadPartImage, uploadPartImageHandler);
router.post("/:id/verify-stock", protect, authorize("Seller"), verifyStock);

module.exports = router;