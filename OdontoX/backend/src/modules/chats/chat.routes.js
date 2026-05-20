const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const {
  createChat,
  getChats,
  archiveChat,
  pinChat,
  createMessageHandler,
  getMessages,
  generateXrayRecommendationsHandler,
  analyzeXrayHandler,
  createAgentMessageHandler,
} = require("./chat.controller");

const router = express.Router();
const upload = require("../../config/multer");
router.post("/", authMiddleware, createChat);
router.get("/", authMiddleware, getChats);
router.patch("/:chatId/pin", authMiddleware, pinChat);
router.patch("/:chatId/archive", authMiddleware, archiveChat);
router.delete("/:chatId", authMiddleware, archiveChat);
router.post("/:chatId/messages", authMiddleware, createMessageHandler);
router.get("/:chatId/messages", authMiddleware, getMessages);
router.post(
  "/:chatId/xray-recommendations",
  authMiddleware,
  generateXrayRecommendationsHandler
);
router.post(
  "/:chatId/analyze-xray",
  authMiddleware,
  upload.single("image"),
  analyzeXrayHandler
);
router.post(
  "/:chatId/agent-message",
   authMiddleware, 
   createAgentMessageHandler
  );
router.post(
  "/:chatId/assistant-message",
  authMiddleware,
  createAgentMessageHandler
);

module.exports = router;
