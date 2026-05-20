const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const roleMiddleware = require("../../middlewares/role.middleware");
const ApiError = require("../../utils/ApiError");
const controller = require("./doctor-ai.controller");

const router = express.Router();
const uploadDir = path.resolve(process.cwd(), "uploads", "doctor-ai");

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!String(file.mimetype || "").startsWith("image/")) {
      cb(new ApiError(400, "Only image uploads are allowed"));
      return;
    }
    cb(null, true);
  },
});

router.use(roleMiddleware("dentist"));

router.get("/chats", controller.listChats);
router.post("/chats", controller.createChat);
router.patch("/chats/:chatId", controller.updateChat);
router.patch("/chats/:chatId/pin", controller.pinChat);
router.delete("/chats/:chatId", controller.archiveChat);
router.get("/chats/:chatId/messages", controller.getChatMessages);
router.post("/chats/:chatId/messages", controller.sendChatMessage);
router.patch("/chats/:chatId/archive", controller.archiveChat);
router.post("/chat", controller.createChatReply);
router.post("/analyses", upload.single("image"), controller.createAnalysis);
router.get("/analyses", controller.listAnalyses);
router.get("/analyses/:id", controller.getAnalysis);
router.get("/analyses/:id/image", controller.getImage);
router.get("/analyses/:id/annotated-image", controller.getAnnotatedImage);
router.get("/analyses/:id/pdf", controller.getPdf);
router.post("/analyses/:id/feedback", controller.createFeedback);

module.exports = router;
