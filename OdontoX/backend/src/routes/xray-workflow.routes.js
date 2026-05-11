const express = require("express");
const authMiddleware = require("../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../middlewares/require-phone.middleware");
const upload = require("../config/multer");
const roleMiddleware = require("../middlewares/role.middleware");
const {
  uploadXrayHandler,
  analyzeXrayHandler,
  saveAiResultHandler,
} = require("../controllers/xray-workflow.controller");

const router = express.Router();

router.post("/xrays", authMiddleware, requirePhoneMiddleware, upload.single("image"), uploadXrayHandler);
router.post("/xrays/:id/analyze", authMiddleware, requirePhoneMiddleware, analyzeXrayHandler);
router.post("/ai/runs/:id/result", authMiddleware, requirePhoneMiddleware, roleMiddleware("dentist", "admin"), saveAiResultHandler);

module.exports = router;
