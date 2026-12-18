const express = require("express");
const router = express.Router();

const {
    downtimeCalculator,
    getAiIntegrationStatus,
    identifyPart
} = require("../controllers/utilityController");
const { protect } = require("../middleware/authMiddleware");
const { uploadMemoryImage } = require("../middleware/uploadMiddleware");

router.post("/tools/downtime-calculator", downtimeCalculator);
router.get("/ai/status", getAiIntegrationStatus);
router.post("/ai/identify", protect, uploadMemoryImage, identifyPart);

module.exports = router;
