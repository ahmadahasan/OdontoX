const fs = require("fs");
const path = require("path");
const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const {
  ChatSession,
  DoctorAiAnalysis,
  DoctorAiFeedback,
  User,
} = require("../../models");
const {
  insertMessageRecord,
  listMessagesBySessionId,
} = require("../messages/message.store");
const {
  buildAnalysisSummary,
  createAnnotatedSvg,
} = require("../ai/ai.service");
const { isProductionDetection } = require("../ai/detection-constants");
const { runDentalDetection } = require("../ai/providers/yolo.provider");
const { getDoctorClinicalReply } = require("./doctor-chatbot.provider");

const CHAT_HISTORY_MAX_MESSAGES = 16;
const CHAT_HISTORY_MAX_CHARS = 12000;
const CHAT_CHANNEL = "support";
const DEFAULT_DOCTOR_CHAT_TITLE = "New clinical chat";
const PLACEHOLDER_TITLE_PATTERN = /^(new clinical chat|new chat|chat \d+|clinical chat)$/i;

const toRelativePath = (filePath) => {
  if (!filePath) return null;
  return path.isAbsolute(filePath) ? path.relative(process.cwd(), filePath) : filePath;
};

const parsePayload = (value) => {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch (_err) {
      return null;
    }
  }
  return value;
};

const buildDoctorReportPayload = ({
  analysisId,
  aiRunId,
  modelVersion,
  originalFilename,
  detections,
  summary,
  annotatedImagePath,
}) => ({
  version: 1,
  type: "doctor_ai_analysis_report",
  title: "OdontoX Doctor AI X-ray Analysis",
  generated_at: new Date().toISOString(),
  summary,
  model_version: modelVersion,
  ai_run_id: aiRunId,
  doctor_ai_analysis_id: analysisId,
  original_filename: originalFilename,
  findings: detections.map((detection) => ({
    condition_name: detection.condition_name,
    confidence: detection.confidence,
    x: detection.x,
    y: detection.y,
    w: detection.w,
    h: detection.h,
    points: Array.isArray(detection.points) ? detection.points : [],
    mask_source: detection.mask_source || "unknown",
    detected_at: new Date().toISOString(),
  })),
  disclaimer:
    "AI-generated findings are clinical decision support and must be interpreted by a qualified dentist.",
  artifacts: {
    annotated_image_path: annotatedImagePath,
  },
});

const mapAnalysis = (analysis) => {
  const plain = typeof analysis.toJSON === "function" ? analysis.toJSON() : analysis;
  const payload = parsePayload(plain.report_payload);
  return {
    id: Number(plain.id),
    doctor_id: Number(plain.doctor_id),
    ai_run_id: plain.ai_run_id == null ? null : Number(plain.ai_run_id),
    original_filename: plain.original_filename,
    created_at: plain.created_at,
    report_payload: payload,
    image_url: `/dentists/me/ai/analyses/${plain.id}/image`,
    annotated_image_url: plain.annotated_image_path
      ? `/dentists/me/ai/analyses/${plain.id}/annotated-image`
      : null,
    pdf_url: `/dentists/me/ai/analyses/${plain.id}/pdf`,
  };
};

const persistDoctorAiRun = async ({ aiResult }) => {
  try {
    const [result] = await sequelize.query(
      `
      INSERT INTO ai_runs (
        xray_id,
        model_version,
        created_at,
        status,
        raw_output
      )
      VALUES (
        NULL,
        :modelVersion,
        NOW(),
        'completed',
        :rawOutput
      )
      `,
      {
        replacements: {
          modelVersion: aiResult.model_version || "unknown",
          rawOutput: JSON.stringify(aiResult),
        },
      }
    );

    const aiRunId = typeof result === "number" ? result : result?.insertId;
    if (!aiRunId) {
      console.warn("[Doctor AI] AI run created but id was not returned");
      return null;
    }

    for (const detection of aiResult.detections || []) {
      await sequelize.query(
        `
        INSERT INTO detections (
          run_id,
          condition_name,
          confidence
        )
        VALUES (
          :runId,
          :conditionName,
          :confidence
        )
        `,
        {
          replacements: {
            runId: aiRunId,
            conditionName: detection.condition_name,
            confidence: detection.confidence,
          },
        }
      );
    }

    return aiRunId;
  } catch (error) {
    console.warn(
      `[Doctor AI] Could not persist optional ai_run for doctor analysis: ${error && error.message}`
    );
    return null;
  }
};

const createAnalysis = async ({ doctorId, file }) => {
  if (!file) {
    throw new ApiError(400, "X-ray image is required");
  }

  const storedPath = toRelativePath(file.path);
  const aiResult = await runDentalDetection({ imagePath: file.path });
  const rawDetections = Array.isArray(aiResult.detections) ? aiResult.detections : [];
  const detections = rawDetections.filter(isProductionDetection);

  for (const detection of detections) {
    if (!isProductionDetection(detection)) {
      throw new ApiError(500, "AI pipeline integrity error: non-production detection reached persistence gate");
    }
  }

  const annotatedImagePath = createAnnotatedSvg({
    imagePath: path.resolve(process.cwd(), storedPath),
    detections,
  });
  const filteredResult = { ...aiResult, detections };
  const aiRunId = await persistDoctorAiRun({ aiResult: filteredResult });
  const summary = aiResult.summary || buildAnalysisSummary(detections);

  const analysis = await DoctorAiAnalysis.create({
    doctor_id: doctorId,
    ai_run_id: aiRunId,
    original_filename: file.originalname || null,
    storage_path: storedPath,
    annotated_image_path: annotatedImagePath,
    report_payload: buildDoctorReportPayload({
      analysisId: null,
      aiRunId,
      modelVersion: aiResult.model_version,
      originalFilename: file.originalname || null,
      detections,
      summary,
      annotatedImagePath,
    }),
    created_at: new Date(),
  });

  const payload = buildDoctorReportPayload({
    analysisId: analysis.id,
    aiRunId,
    modelVersion: aiResult.model_version,
    originalFilename: file.originalname || null,
    detections,
    summary,
    annotatedImagePath,
  });
  await analysis.update({ report_payload: payload });

  return mapAnalysis({ ...analysis.toJSON(), report_payload: payload });
};

const listAnalyses = async ({ doctorId }) => {
  const analyses = await DoctorAiAnalysis.findAll({
    where: { doctor_id: doctorId },
    order: [["created_at", "DESC"], ["id", "DESC"]],
  });
  return analyses.map(mapAnalysis);
};

const getOwnedAnalysisRecord = async ({ doctorId, analysisId }) => {
  const analysis = await DoctorAiAnalysis.findOne({
    where: { id: analysisId, doctor_id: doctorId },
  });
  if (!analysis) {
    throw new ApiError(404, "Doctor AI analysis not found");
  }
  return analysis;
};

const getAnalysis = async ({ doctorId, analysisId }) =>
  mapAnalysis(await getOwnedAnalysisRecord({ doctorId, analysisId }));

const buildFallbackTopic = (text) => {
  const words = String(text || "")
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((word) => !["the", "and", "for", "with", "about", "please"].includes(word.toLowerCase()))
    .slice(0, 4);
  return words.length ? words.join(" ") : "Clinical chat";
};

const generateDoctorChatTitle = (text) => {
  const cleaned = String(text || "").trim();
  if (!cleaned) return DEFAULT_DOCTOR_CHAT_TITLE;
  if (/\bx[\s-]?ray\b/i.test(cleaned)) return "Review X-ray analysis";
  return buildFallbackTopic(cleaned).slice(0, 80);
};

const buildAnalysisChatTitle = (analysis) => {
  const filename = String(analysis?.original_filename || "").trim();
  if (filename) {
    return `${filename} clinical review`.slice(0, 255);
  }
  const createdAt = analysis?.created_at ? new Date(analysis.created_at) : new Date();
  const timestamp = Number.isNaN(createdAt.getTime())
    ? new Date().toLocaleString()
    : createdAt.toLocaleString();
  return `Clinical review ${timestamp}`.slice(0, 255);
};

const getDoctorChatSession = async ({ doctorId, chatId, includeClosed = false }) => {
  const where = {
    id: chatId,
    type: "ai",
    dentist_id: doctorId,
    patient_id: null,
    clinic_id: null,
  };
  if (!includeClosed) {
    where.status = "active";
  }

  const session = await ChatSession.findOne({ where });
  if (!session) {
    throw new ApiError(404, "Doctor AI chat not found");
  }
  return session;
};

const getMessageAnalysisId = (message) => {
  const content = message?.content || {};
  const value = content.doctor_ai_analysis_id || content.analysis_id;
  return value == null || value === "" ? null : Number(value);
};

const getMessageAiRunId = (message) => {
  const content = message?.content || {};
  const value = content.ai_run_id;
  return value == null || value === "" ? null : Number(value);
};

const toDoctorChatMessage = (message, doctorId) => ({
  id: Number(message.id),
  role: Number(message.sender_id) === Number(doctorId) ? "user" : "assistant",
  content: message.content?.text || "",
  type: message.content?.type || "text",
  created_at: message.created_at,
  analysis_id: getMessageAnalysisId(message),
  ai_run_id: getMessageAiRunId(message),
  original_filename: message.content?.original_filename || null,
});

const toDoctorChatSummary = async (session) => {
  const messages = await listMessagesBySessionId({ sessionId: session.id });
  const latestWithAnalysis = [...messages].reverse().find((message) => getMessageAnalysisId(message));
  return {
    id: Number(session.id),
    title: session.title || `Chat ${session.id}`,
    created_at: session.created_at,
    updated_at: session.last_message_at || session.created_at,
    status: session.status || "active",
    is_pinned: Boolean(session.is_pinned),
    is_empty: messages.length === 0,
    message_count: messages.length,
    analysis_id: latestWithAnalysis ? getMessageAnalysisId(latestWithAnalysis) : null,
    ai_run_id: latestWithAnalysis ? getMessageAiRunId(latestWithAnalysis) : null,
  };
};

const listDoctorChatSessions = async ({ doctorId }) => {
  const sessions = await ChatSession.findAll({
    where: {
      type: "ai",
      dentist_id: doctorId,
      patient_id: null,
      clinic_id: null,
      status: "active",
    },
    order: [["is_pinned", "DESC"], ["last_message_at", "DESC"], ["id", "DESC"]],
  });
  return Promise.all(sessions.map(toDoctorChatSummary));
};

const createDoctorChatSession = async ({ doctorId, title, analysisId }) => {
  let analysis = null;
  if (analysisId !== null && typeof analysisId !== "undefined" && analysisId !== "") {
    analysis = await getOwnedAnalysisRecord({ doctorId, analysisId });
  }

  const cleanTitle = String(title || "").trim();
  const session = await ChatSession.create({
    type: "ai",
    title: cleanTitle && !PLACEHOLDER_TITLE_PATTERN.test(cleanTitle)
      ? cleanTitle.slice(0, 255)
      : analysis
        ? buildAnalysisChatTitle(analysis)
        : DEFAULT_DOCTOR_CHAT_TITLE,
    clinic_id: null,
    patient_id: null,
    dentist_id: doctorId,
    created_at: new Date(),
    last_message_at: new Date(),
    closed_at: null,
    status: "active",
    is_pinned: false,
  });

  if (analysis) {
    const filename = analysis.original_filename || `analysis-${analysis.id}`;
    await insertMessageRecord({
      channel: CHAT_CHANNEL,
      senderId: null,
      receiverId: doctorId,
      sessionId: session.id,
      payload: {
        type: "doctor_ai_analysis",
        text: `Analyzed ${filename}`,
        doctor_ai_analysis_id: Number(analysis.id),
        ai_run_id: analysis.ai_run_id == null ? null : Number(analysis.ai_run_id),
        original_filename: analysis.original_filename || null,
      },
      type: "text",
    });
  }

  return toDoctorChatSummary(session);
};

const getDoctorChatMessages = async ({ doctorId, chatId }) => {
  await getDoctorChatSession({ doctorId, chatId });
  const messages = await listMessagesBySessionId({ sessionId: chatId });
  return messages
    .filter((message) => message.content?.type === "text" || message.content?.type === "doctor_ai_analysis")
    .map((message) => toDoctorChatMessage(message, doctorId));
};

const buildPersistedChatHistoryWindow = (messages, doctorId, excludeMessageId = null) => {
  const textMessages = messages
    .filter((message) => String(message.id) !== String(excludeMessageId))
    .filter((message) => message.content?.type === "text" && typeof message.content?.text === "string")
    .map((message) => ({
      role: Number(message.sender_id) === Number(doctorId) ? "user" : "assistant",
      content: message.content.text.trim(),
    }))
    .filter((turn) => turn.content)
    .slice(-CHAT_HISTORY_MAX_MESSAGES);

  let total = 0;
  const result = [];
  for (let i = textMessages.length - 1; i >= 0; i--) {
    const turn = textMessages[i];
    if (total + turn.content.length > CHAT_HISTORY_MAX_CHARS && result.length > 0) {
      break;
    }
    result.unshift(turn);
    total += turn.content.length;
  }
  return result;
};

const inferAnalysisForDoctorChat = async ({ doctorId, requestedAnalysisId, messages }) => {
  if (requestedAnalysisId !== null && typeof requestedAnalysisId !== "undefined" && requestedAnalysisId !== "") {
    return getOwnedAnalysisRecord({ doctorId, analysisId: requestedAnalysisId });
  }

  const latestAnalysisMessage = [...messages].reverse().find((message) => getMessageAnalysisId(message));
  if (latestAnalysisMessage) {
    return getOwnedAnalysisRecord({
      doctorId,
      analysisId: getMessageAnalysisId(latestAnalysisMessage),
    });
  }

  return getLatestOwnedAnalysisRecord({ doctorId });
};

const touchDoctorChatSession = async (session, transaction = undefined) => {
  await session.update({ last_message_at: new Date() }, transaction ? { transaction } : undefined);
};

const updateDoctorChatTitleIfNeeded = async ({ session, question }) => {
  if (session.title && !PLACEHOLDER_TITLE_PATTERN.test(session.title.trim())) {
    return;
  }
  await session.update({ title: generateDoctorChatTitle(question) });
};

const sendDoctorChatMessage = async ({ doctorId, chatId, question, analysisId }) => {
  const cleanQuestion = String(question || "").trim();
  if (!cleanQuestion) {
    throw new ApiError(400, "Question is required");
  }

  const session = await getDoctorChatSession({ doctorId, chatId });
  const priorMessages = await listMessagesBySessionId({ sessionId: session.id });
  const analysis = await inferAnalysisForDoctorChat({
    doctorId,
    requestedAnalysisId: analysisId,
    messages: priorMessages,
  });

  await updateDoctorChatTitleIfNeeded({ session, question: cleanQuestion });

  const userMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: doctorId,
    receiverId: null,
    sessionId: session.id,
    payload: {
      type: "text",
      text: cleanQuestion,
      doctor_ai_analysis_id: Number(analysis.id),
      ai_run_id: analysis.ai_run_id == null ? null : Number(analysis.ai_run_id),
    },
    type: "text",
  });

  const messagesAfterUser = await listMessagesBySessionId({ sessionId: session.id });
  const analysisContext = toDoctorAnalysisContext(analysis);
  const reply = await getDoctorClinicalReply({
    question: cleanQuestion,
    analysisContext,
    chatHistory: buildPersistedChatHistoryWindow(messagesAfterUser, doctorId, userMessage.id),
  });

  const assistantMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: null,
    receiverId: doctorId,
    sessionId: session.id,
    payload: {
      type: "text",
      text: reply,
      doctor_ai_analysis_id: Number(analysis.id),
      ai_run_id: analysis.ai_run_id == null ? null : Number(analysis.ai_run_id),
    },
    type: "text",
  });

  await touchDoctorChatSession(session);

  return {
    reply,
    analysis_id: Number(analysis.id),
    ai_run_id: analysis.ai_run_id == null ? null : Number(analysis.ai_run_id),
    user_message: toDoctorChatMessage(userMessage, doctorId),
    assistant_message: toDoctorChatMessage(assistantMessage, doctorId),
    chat: await toDoctorChatSummary(session),
  };
};

const archiveDoctorChatSession = async ({ doctorId, chatId }) => {
  const session = await getDoctorChatSession({ doctorId, chatId });
  await session.update({
    status: "closed",
    closed_at: new Date(),
  });
  return toDoctorChatSummary(session);
};

const updateDoctorChatSession = async ({ doctorId, chatId, title }) => {
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) {
    throw new ApiError(400, "Chat title is required");
  }
  if (cleanTitle.length > 255) {
    throw new ApiError(400, "Chat title must be 255 characters or fewer");
  }

  const session = await getDoctorChatSession({ doctorId, chatId });
  await session.update({ title: cleanTitle });
  return toDoctorChatSummary(session);
};

const pinDoctorChatSession = async ({ doctorId, chatId, isPinned }) => {
  const session = await getDoctorChatSession({ doctorId, chatId });
  await session.update({ is_pinned: Boolean(isPinned) });
  return toDoctorChatSummary(session);
};

const normalizeChatHistory = (chatHistory) => {
  if (!Array.isArray(chatHistory)) return [];

  const recent = chatHistory
    .filter((turn) => turn && (turn.role === "user" || turn.role === "assistant"))
    .map((turn) => ({
      role: turn.role,
      content: String(turn.content || "").trim(),
    }))
    .filter((turn) => turn.content)
    .slice(-CHAT_HISTORY_MAX_MESSAGES);

  let total = 0;
  const result = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const turn = recent[i];
    if (total + turn.content.length > CHAT_HISTORY_MAX_CHARS && result.length > 0) {
      break;
    }
    result.unshift(turn);
    total += turn.content.length;
  }
  return result;
};

const getLatestOwnedAnalysisRecord = async ({ doctorId }) => {
  const analysis = await DoctorAiAnalysis.findOne({
    where: { doctor_id: doctorId },
    order: [["created_at", "DESC"], ["id", "DESC"]],
  });
  if (!analysis) {
    throw new ApiError(404, "No Doctor AI analysis found. Analyze an X-ray first.");
  }
  return analysis;
};

const toDoctorAnalysisContext = (analysis) => {
  const payload = parsePayload(analysis.report_payload) || {};
  const findings = Array.isArray(payload.findings) ? payload.findings : [];

  return {
    analysis_id: Number(analysis.id),
    ai_run_id: analysis.ai_run_id == null ? null : Number(analysis.ai_run_id),
    created_at: analysis.created_at,
    original_filename: analysis.original_filename,
    summary: payload.summary || null,
    model_version: payload.model_version || null,
    findings: findings.map((finding) => ({
      condition_name: finding.condition_name,
      confidence: finding.confidence,
      severity: finding.severity,
      x: finding.x,
      y: finding.y,
      w: finding.w,
      h: finding.h,
      mask_source: finding.mask_source,
      points_count: Array.isArray(finding.points) ? finding.points.length : 0,
      detected_at: finding.detected_at,
    })),
    disclaimer:
      payload.disclaimer ||
      "AI-generated findings are clinical decision support and must be interpreted by a qualified dentist.",
  };
};

const createDoctorChatReply = async ({ doctorId, question, analysisId, chatHistory }) => {
  const cleanQuestion = String(question || "").trim();
  if (!cleanQuestion) {
    throw new ApiError(400, "Question is required");
  }

  let analysis;
  if (analysisId !== null && typeof analysisId !== "undefined" && analysisId !== "") {
    analysis = await getOwnedAnalysisRecord({ doctorId, analysisId });
  } else {
    analysis = await getLatestOwnedAnalysisRecord({ doctorId });
  }

  const analysisContext = toDoctorAnalysisContext(analysis);
  const reply = await getDoctorClinicalReply({
    question: cleanQuestion,
    analysisContext,
    chatHistory: normalizeChatHistory(chatHistory),
  });

  return {
    reply,
    analysis_id: Number(analysis.id),
    ai_run_id: analysis.ai_run_id == null ? null : Number(analysis.ai_run_id),
  };
};

const resolveOwnedFile = async ({ doctorId, analysisId, kind }) => {
  const analysis = await getOwnedAnalysisRecord({ doctorId, analysisId });
  const filePath = kind === "annotated" ? analysis.annotated_image_path : analysis.storage_path;
  if (!filePath) {
    throw new ApiError(404, "Analysis file not available");
  }

  const absolutePath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(absolutePath)) {
    throw new ApiError(404, "Analysis file not found");
  }

  return { analysis, absolutePath };
};

const getPdfReport = async ({ doctorId, analysisId }) => {
  const analysis = await getOwnedAnalysisRecord({ doctorId, analysisId });
  return {
    id: analysis.id,
    xray_id: null,
    original_filename: analysis.original_filename,
    storage_path: analysis.storage_path,
    created_at: analysis.created_at,
    payload: parsePayload(analysis.report_payload),
  };
};

const createFeedback = async ({ doctorId, analysisId, feedbackText, rating }) => {
  const text = String(feedbackText || "").trim();
  if (!text) {
    throw new ApiError(400, "Feedback text is required");
  }

  let normalizedRating = null;
  if (rating !== null && typeof rating !== "undefined" && rating !== "") {
    normalizedRating = Number(rating);
    if (!Number.isInteger(normalizedRating) || normalizedRating < 1 || normalizedRating > 5) {
      throw new ApiError(400, "Rating must be an integer from 1 to 5");
    }
  }

  const analysis = await getOwnedAnalysisRecord({ doctorId, analysisId });
  const feedback = await DoctorAiFeedback.create({
    doctor_id: doctorId,
    doctor_ai_analysis_id: analysis.id,
    ai_run_id: analysis.ai_run_id,
    feedback_text: text,
    rating: normalizedRating,
    created_at: new Date(),
  });

  return {
    id: Number(feedback.id),
    doctor_ai_analysis_id: Number(feedback.doctor_ai_analysis_id),
    ai_run_id: feedback.ai_run_id == null ? null : Number(feedback.ai_run_id),
    feedback_text: feedback.feedback_text,
    rating: feedback.rating,
    created_at: feedback.created_at,
  };
};

const listFeedbackForAdmin = async () => {
  const feedbackRows = await DoctorAiFeedback.findAll({
    include: [
      {
        model: User,
        as: "doctor",
        attributes: ["id", "full_name", "email", "phone"],
      },
      {
        model: DoctorAiAnalysis,
        as: "analysis",
      },
    ],
    order: [["created_at", "DESC"], ["id", "DESC"]],
  });

  return feedbackRows.map((feedback) => {
    const plain = feedback.toJSON();
    const analysis = plain.analysis ? mapAnalysis(plain.analysis) : null;
    return {
      id: Number(plain.id),
      doctor_id: Number(plain.doctor_id),
      doctor_ai_analysis_id: Number(plain.doctor_ai_analysis_id),
      ai_run_id: plain.ai_run_id == null ? null : Number(plain.ai_run_id),
      feedback_text: plain.feedback_text,
      rating: plain.rating,
      created_at: plain.created_at,
      doctor: plain.doctor
        ? {
            id: Number(plain.doctor.id),
            full_name: plain.doctor.full_name,
            email: plain.doctor.email,
            phone: plain.doctor.phone,
          }
        : null,
      analysis: analysis
        ? {
            ...analysis,
            image_url: `/admin/doctor-ai-feedback/${plain.id}/image`,
            annotated_image_url: analysis.annotated_image_url
              ? `/admin/doctor-ai-feedback/${plain.id}/annotated-image`
              : null,
          }
        : null,
    };
  });
};

const getAdminFeedbackFile = async ({ feedbackId, kind }) => {
  const feedback = await DoctorAiFeedback.findByPk(feedbackId, {
    include: [{ model: DoctorAiAnalysis, as: "analysis" }],
  });
  if (!feedback || !feedback.analysis) {
    throw new ApiError(404, "Doctor AI feedback not found");
  }

  const filePath = kind === "annotated"
    ? feedback.analysis.annotated_image_path
    : feedback.analysis.storage_path;
  if (!filePath) {
    throw new ApiError(404, "Analysis file not available");
  }

  const absolutePath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(absolutePath)) {
    throw new ApiError(404, "Analysis file not found");
  }

  return { feedback, absolutePath };
};

module.exports = {
  createAnalysis,
  listAnalyses,
  getAnalysis,
  resolveOwnedFile,
  getPdfReport,
  createFeedback,
  createDoctorChatReply,
  listDoctorChatSessions,
  createDoctorChatSession,
  getDoctorChatMessages,
  sendDoctorChatMessage,
  archiveDoctorChatSession,
  updateDoctorChatSession,
  pinDoctorChatSession,
  listFeedbackForAdmin,
  getAdminFeedbackFile,
};
