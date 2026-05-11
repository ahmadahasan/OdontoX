const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const {
  getMessageReports,
  getMessageReport,
  createMessageReportHandler,
  updateMessageReportHandler,
} = require("./message-report.controller");

const router = express.Router();

router.get("/", authMiddleware, getMessageReports);
router.post("/", authMiddleware, createMessageReportHandler);
router.get("/:id", authMiddleware, getMessageReport);
router.patch("/:id", authMiddleware, updateMessageReportHandler);

module.exports = router;
