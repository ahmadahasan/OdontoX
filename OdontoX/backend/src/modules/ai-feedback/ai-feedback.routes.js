const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const {
  getAiFeedbackEntries,
  getAiFeedbackEntry,
  createAiFeedbackHandler,
} = require("./ai-feedback.controller");

const router = express.Router();

router.get("/", authMiddleware, getAiFeedbackEntries);
router.post("/", authMiddleware, createAiFeedbackHandler);
router.get("/:id", authMiddleware, getAiFeedbackEntry);

module.exports = router;
