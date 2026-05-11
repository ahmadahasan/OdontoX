const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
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

router.get("/public/welcome", getPublicSupportWelcome);
router.post("/public/chat", chatWithPublicSupport);

router.post("/tickets", authMiddleware, openSupportTicket);
router.get("/tickets/current", authMiddleware, getCurrentSupportTicket);
router.get("/tickets/:ticketId", authMiddleware, getSupportTicket);
router.get("/tickets/:ticketId/messages", authMiddleware, getSupportMessages);
router.post("/tickets/:ticketId/messages", authMiddleware, createSupportMessage);

module.exports = router;
