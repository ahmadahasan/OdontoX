const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const upload = require("../../config/multer");
const { getXrayResults } = require("../ai/ai.controller");
const {
  uploadXray,
  getXrays,
  getXray,
  getXrayFile,
  deleteXray,
} = require("./xray.controller");

const router = express.Router();

router.post("/upload", authMiddleware, upload.single("image"), uploadXray);
router.get("/", authMiddleware, getXrays);
router.get("/:id", authMiddleware, getXray);
router.get("/:id/results", authMiddleware, getXrayResults);
router.get("/:id/file", authMiddleware, getXrayFile);
router.delete("/:id", authMiddleware, deleteXray);

module.exports = router;
