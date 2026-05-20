const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../../middlewares/require-phone.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const upload = require("../../config/multer");
const {
  analyzeXrayHandler,
  createAssistantMessageHandler,
  chatStreamHandler,
  getAiRun,
  getDetections,
  analyzeStoredXray,
  getXrayResults,
  generateTreatmentPlanHandler,
  schedulingChatHandler,
  schedulingBookHandler,
} = require("./ai.controller");

const router = express.Router();

router.post("/analyze", authMiddleware, analyzeStoredXray);
router.post(
  "/chats/:chatId/analyze-xray",
  authMiddleware,
  upload.single("image"),
  analyzeXrayHandler
);
router.post(
  "/chats/:chatId/assistant-message",
  authMiddleware,
  createAssistantMessageHandler
);
router.get("/runs/:runId", authMiddleware, getAiRun);
router.get("/runs/:runId/detections", authMiddleware, getDetections);
router.get("/xrays/:id/results", authMiddleware, getXrayResults);
// Phase 3A: AI treatment-plan suggestion (advisory; access-checked via ai_run_id).
router.post("/treatment-plan", authMiddleware, generateTreatmentPlanHandler);
// Phase 6.3: Streaming RAG chat via SSE (requires STREAM_RAG=true).
router.post("/chat-stream", authMiddleware, chatStreamHandler);
// Phase 3B: Scheduling chat (read-only agent — booking disabled until P4c).
router.post("/scheduling-chat", authMiddleware, schedulingChatHandler);
router.post(
  "/scheduling-book",
  authMiddleware,
  requirePhoneMiddleware,
  roleMiddleware("patient"),
  schedulingBookHandler
);

module.exports = router;
