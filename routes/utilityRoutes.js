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
const { samples } = require("../services/partSamples");
const imageRoot = require("node:path").resolve(__dirname, "../images");
router.get("/ai/samples", (req,res) => {
    res.json({success:true, samples:samples.map(({id,label,term,url})=>({id,label,term,url}))});
});
router.get("/ai/samples/:id", (req,res) => {
    const sample = samples.find(s=>s.id === req.params.id);
    if (!sample) return res.status(404).json({ success:false, message:"Unknown sample" });
    return res.sendFile(sample.file, {root:imageRoot, maxAge:"1d"});
});
router.get("/ai/status", getAiIntegrationStatus);
router.post("/ai/identify", protect, uploadMemoryImage, identifyPart);

module.exports = router;
