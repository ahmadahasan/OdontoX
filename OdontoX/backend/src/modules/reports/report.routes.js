const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const {
  getReport,
  exportReportPdf,
  getAnnotatedImage,
} = require("./report.controller");

const router = express.Router();

router.get("/:id", authMiddleware, getReport);
router.get("/:id/pdf", authMiddleware, exportReportPdf);
router.get("/:id/annotated-image", authMiddleware, getAnnotatedImage);

module.exports = router;
