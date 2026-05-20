const path = require("path");
const asyncHandler = require("../../utils/asyncHandler");
const { buildPdfBuffer } = require("../reports/report.service");
const service = require("./doctor-ai.service");

const send = (res, status, message, data) =>
  res.status(status).json({ success: true, message, data });

const createAnalysis = asyncHandler(async (req, res) => {
  const data = await service.createAnalysis({
    doctorId: req.user.id,
    file: req.file,
  });
  send(res, 201, "Doctor AI analysis created successfully", data);
});

const listAnalyses = asyncHandler(async (req, res) => {
  send(
    res,
    200,
    "Doctor AI analyses fetched successfully",
    await service.listAnalyses({ doctorId: req.user.id })
  );
});

const getAnalysis = asyncHandler(async (req, res) => {
  send(
    res,
    200,
    "Doctor AI analysis fetched successfully",
    await service.getAnalysis({
      doctorId: req.user.id,
      analysisId: req.params.id,
    })
  );
});

const sendAnalysisFile = (kind) =>
  asyncHandler(async (req, res) => {
    const { absolutePath } = await service.resolveOwnedFile({
      doctorId: req.user.id,
      analysisId: req.params.id,
      kind,
    });
    res.sendFile(absolutePath);
  });

const getPdf = asyncHandler(async (req, res) => {
  const report = await service.getPdfReport({
    doctorId: req.user.id,
    analysisId: req.params.id,
  });
  const buffer = await buildPdfBuffer(report);
  const filename = `odontox-doctor-ai-analysis-${req.params.id}.pdf`;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(buffer);
});

const createFeedback = asyncHandler(async (req, res) => {
  const data = await service.createFeedback({
    doctorId: req.user.id,
    analysisId: req.params.id,
    feedbackText: req.body.feedback_text || req.body.feedbackText,
    rating: req.body.rating,
  });
  send(res, 201, "Doctor AI feedback submitted successfully", data);
});

const createChatReply = asyncHandler(async (req, res) => {
  const data = await service.createDoctorChatReply({
    doctorId: req.user.id,
    question: req.body.question,
    analysisId: req.body.analysis_id,
    chatHistory: req.body.chat_history,
  });
  send(res, 200, "Doctor AI clinical reply generated successfully", data);
});

const listChats = asyncHandler(async (req, res) => {
  send(
    res,
    200,
    "Doctor AI chats fetched successfully",
    await service.listDoctorChatSessions({ doctorId: req.user.id })
  );
});

const createChat = asyncHandler(async (req, res) => {
  const data = await service.createDoctorChatSession({
    doctorId: req.user.id,
    title: req.body.title,
    analysisId: req.body.analysis_id,
  });
  send(res, 201, "Doctor AI chat created successfully", data);
});

const getChatMessages = asyncHandler(async (req, res) => {
  send(
    res,
    200,
    "Doctor AI chat messages fetched successfully",
    await service.getDoctorChatMessages({
      doctorId: req.user.id,
      chatId: req.params.chatId,
    })
  );
});

const sendChatMessage = asyncHandler(async (req, res) => {
  const data = await service.sendDoctorChatMessage({
    doctorId: req.user.id,
    chatId: req.params.chatId,
    question: req.body.question,
    analysisId: req.body.analysis_id,
  });
  send(res, 201, "Doctor AI chat message sent successfully", data);
});

const archiveChat = asyncHandler(async (req, res) => {
  const data = await service.archiveDoctorChatSession({
    doctorId: req.user.id,
    chatId: req.params.chatId,
  });
  send(res, 200, "Doctor AI chat archived successfully", data);
});

const updateChat = asyncHandler(async (req, res) => {
  const data = await service.updateDoctorChatSession({
    doctorId: req.user.id,
    chatId: req.params.chatId,
    title: req.body.title,
  });
  send(res, 200, "Doctor AI chat updated successfully", data);
});

const pinChat = asyncHandler(async (req, res) => {
  const data = await service.pinDoctorChatSession({
    doctorId: req.user.id,
    chatId: req.params.chatId,
    isPinned: req.body.is_pinned ?? req.body.isPinned,
  });
  send(res, 200, "Doctor AI chat pin state updated successfully", data);
});

const sendAdminFeedbackFile = (kind) =>
  asyncHandler(async (req, res) => {
    const { absolutePath } = await service.getAdminFeedbackFile({
      feedbackId: req.params.feedbackId,
      kind,
    });
    res.sendFile(path.resolve(absolutePath));
  });

module.exports = {
  createAnalysis,
  listAnalyses,
  getAnalysis,
  getImage: sendAnalysisFile("original"),
  getAnnotatedImage: sendAnalysisFile("annotated"),
  getPdf,
  createFeedback,
  createChatReply,
  listChats,
  createChat,
  getChatMessages,
  sendChatMessage,
  archiveChat,
  updateChat,
  pinChat,
  getAdminFeedbackImage: sendAdminFeedbackFile("original"),
  getAdminFeedbackAnnotatedImage: sendAdminFeedbackFile("annotated"),
};
