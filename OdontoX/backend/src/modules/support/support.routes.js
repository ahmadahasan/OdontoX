const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../../middlewares/require-phone.middleware");
const {
  getPublicSupportWelcome,
  chatWithPublicSupport,
} = require("./public-support.controller");
const {
  openSupportTicket,
  getCurrentSupportTicket,
  getSupportTicket,
  getSupportMessages,
  createSupportMessage,
} = require("./support.controller");

const router = express.Router();

// Public endpoints — no auth.
router.get("/public/welcome", getPublicSupportWelcome);
router.post("/public/chat", chatWithPublicSupport);

// Authenticated ticket endpoints — auth + phone gate (matches the rest of
// /api/* protected routes; previously the mount-level middleware in
// routes/index.js provided this, but that wrap also blocked /public/*).
const protect = [authMiddleware, requirePhoneMiddleware];
router.post("/tickets", protect, openSupportTicket);
router.get("/tickets/current", protect, getCurrentSupportTicket);
router.get("/tickets/:ticketId", protect, getSupportTicket);
router.get("/tickets/:ticketId/messages", protect, getSupportMessages);
router.post("/tickets/:ticketId/messages", protect, createSupportMessage);

module.exports = router;
