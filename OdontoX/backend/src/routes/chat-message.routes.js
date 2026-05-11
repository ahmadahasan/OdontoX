const express = require("express");
const authMiddleware = require("../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../middlewares/require-phone.middleware");
const {
  createSessionHandler,
  getSessionHandler,
  sendMessageHandler,
  getSessionMessagesHandler,
  reactToMessageHandler,
} = require("../controllers/chat-message.controller");

const router = express.Router();

router.post("/sessions", authMiddleware, requirePhoneMiddleware, createSessionHandler);
router.get("/sessions/:id", authMiddleware, requirePhoneMiddleware, getSessionHandler);
router.get("/sessions/:id/messages", authMiddleware, requirePhoneMiddleware, getSessionMessagesHandler);
router.post("/messages", authMiddleware, requirePhoneMiddleware, sendMessageHandler);
router.post("/messages/:id/react", authMiddleware, requirePhoneMiddleware, reactToMessageHandler);

module.exports = router;
