const ApiError = require("../../utils/ApiError");
const sequelize = require("../../config/db");
const { ChatSession, Message } = require("../../models");
const { createXray } = require("../xrays/xray.service");
const { runAnalysisPipeline } = require("../ai/ai.service");
const { getLatestReportForXray } = require("../reports/report.service");
const { buildMockAgentReply } = require("../ai/agent.service");
const {
  insertMessageRecord,
  listMessagesBySessionId,
} = require("../messages/message.store");
const { isProductionDetection } = require("../ai/detection-constants");

const CHAT_CHANNEL = "support";
const DEFAULT_CHAT_TITLE = "New chat";
const PLACEHOLDER_TITLE_PATTERN = /^(new chat|chat \d+)$/i;

// Phase 2: chat-history window builder.
// Filters to text messages only, optionally excludes a specific message id
// (used to drop the just-inserted user turn so it isn't duplicated alongside
// the explicit `query` field), takes the last `maxMessages`, then enforces a
// `maxChars` budget by trimming oldest entries first. The Python /ai/chat-rag
// endpoint has its own MAX_HISTORY_TURNS=8 cap as a second guard.
const HISTORY_MAX_MESSAGES = 16;
const HISTORY_MAX_CHARS = 12000;

const buildChatHistoryWindow = (messages, currentUserId, excludeMessageId = null) => {
  const filtered = messages
    .filter((m) =>
      excludeMessageId == null || String(m.id) !== String(excludeMessageId)
    )
    .filter(
      (m) => m.content?.type === "text" && typeof m.content?.text === "string"
    );
  const recent = filtered.slice(-HISTORY_MAX_MESSAGES);

  let total = 0;
  const result = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const m = recent[i];
    if (total + m.content.text.length > HISTORY_MAX_CHARS && result.length > 0) {
      break;
    }
    result.unshift({
      role: Number(m.sender_id) === Number(currentUserId) ? "user" : "assistant",
      content: m.content.text,
    });
    total += m.content.text.length;
  }
  return result;
};

const sentenceCase = (value) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : value;

const buildFallbackTopic = (text) => {
  const stopWords = new Set([
    "a",
    "an",
    "and",
    "are",
    "for",
    "from",
    "help",
    "i",
    "is",
    "it",
    "me",
    "my",
    "of",
    "on",
    "or",
    "please",
    "the",
    "this",
    "to",
    "we",
    "with",
    "you",
  ]);

  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !stopWords.has(token));

  if (tokens.length === 0) {
    return "Conversation";
  }

  return tokens
    .slice(0, 3)
    .map((token) => (token === "xray" ? "X-ray" : sentenceCase(token)))
    .join(" ");
};

const generateTitleFromIntent = ({ text = "", fallbackVerb = "Review" }) => {
  const segments = text
    .split(/[.!?\n]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  const preferredSegment =
    segments.find((segment) =>
      /\b(add|analy[sz]e|audit|build|check|create|fix|implement|list|review|show|stop|terminate|update)\b/i.test(
        segment
      )
    ) || segments[segments.length - 1] || text;

  const subjectText = preferredSegment.toLowerCase();

  if (/\bdatabase\b/.test(subjectText) && /\bendpoints?\b/.test(subjectText)) {
    return "Audit database endpoints";
  }

  if (/\bdatabase\b/.test(subjectText) && /\bfeatures?\b/.test(subjectText)) {
    return "Add database features";
  }

  if (/\bproject\b/.test(subjectText) && /\bendpoints?\b/.test(subjectText)) {
    return "List project endpoints";
  }

  if (/\b(endpoints?)\b/.test(subjectText)) {
    return "List project endpoints";
  }

  if (/\b(terminate|kill|stop)\b/.test(subjectText) && /\bprocess(?:es)?\b/.test(subjectText)) {
    return "Terminate processes";
  }

  if (/\bx[\s-]?ray\b/.test(subjectText)) {
    return "Analyze dental X-ray";
  }

  const verbMatch = subjectText.match(
    /\b(audit|add|analy[sz]e|build|check|create|fix|implement|list|review|show|stop|terminate|update)\b/
  );
  const verb = verbMatch ? sentenceCase(verbMatch[1].replace("analyse", "analyze")) : fallbackVerb;
  const topic = buildFallbackTopic(preferredSegment.replace(verbMatch?.[0] || "", " "));

  return `${verb} ${topic}`.trim();
};

const getChatSession = async ({ chatId, userId }) => {
  const session = await ChatSession.findOne({
    where: {
      id: chatId,
      type: "ai",
      patient_id: userId,
      status: "active",
    },
  });

  if (!session) {
    throw new ApiError(404, "Chat not found or access denied");
  }

  return session;
};

const toChatSummary = async (session) => {
  const updatedAt = session.last_message_at || session.created_at;
  const messageCount = await Message.count({
    where: {
      session_id: session.id,
    },
  });

  return {
    id: Number(session.id),
    title: session.title || `Chat ${session.id}`,
    created_at: session.created_at,
    updated_at: updatedAt,
    is_empty: messageCount === 0,
  };
};

const updateSessionTitleIfNeeded = async ({ session, sourceText, fallbackVerb }) => {
  if (session.title && !PLACEHOLDER_TITLE_PATTERN.test(session.title.trim())) {
    return session.title;
  }

  const nextTitle = generateTitleFromIntent({
    text: sourceText,
    fallbackVerb,
  });

  await session.update({ title: nextTitle });
  return nextTitle;
};

const touchSession = async (session) => {
  await session.update({ last_message_at: new Date() });
};

const createChatSession = async ({ userId, title = DEFAULT_CHAT_TITLE }) => {
  const activeSessions = await ChatSession.findAll({
    where: {
      type: "ai",
      patient_id: userId,
      status: "active",
    },
    order: [
      ["last_message_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  for (const session of activeSessions) {
    const messageCount = await Message.count({
      where: {
        session_id: session.id,
      },
    });

    if (messageCount === 0) {
      return toChatSummary(session);
    }
  }

  const session = await ChatSession.create({
    type: "ai",
    title: PLACEHOLDER_TITLE_PATTERN.test(title?.trim() || "")
      ? DEFAULT_CHAT_TITLE
      : title?.trim() || DEFAULT_CHAT_TITLE,
    clinic_id: null,
    patient_id: userId,
    dentist_id: null,
    created_at: new Date(),
    last_message_at: new Date(),
    closed_at: null,
    status: "active",
  });

  return toChatSummary(session);
};

const getUserChats = async (userId) => {
  const sessions = await ChatSession.findAll({
    where: {
      type: "ai",
      patient_id: userId,
      status: "active",
    },
    order: [
      ["last_message_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  return Promise.all(sessions.map(toChatSummary));
};

const archiveChatSession = async ({ chatId, userId }) => {
  const session = await getChatSession({ chatId, userId });

  await session.update({
    status: "closed",
    closed_at: new Date(),
  });

  return toChatSummary(session);
};

const createMessage = async ({ chatId, userId, content }) => {
  const session = await getChatSession({ chatId, userId });
  await updateSessionTitleIfNeeded({
    session,
    sourceText: content,
    fallbackVerb: "Discuss",
  });

  const message = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: userId,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "text",
      text: content,
    },
  });

  await touchSession(session);
  return message;
};

const getChatMessages = async ({ chatId, userId }) => {
  await getChatSession({ chatId, userId });
  return listMessagesBySessionId({ sessionId: chatId });
};

const analyzeXray = async ({ chatId, userId, file }) => {
  const session = await getChatSession({ chatId, userId });

  if (!file) {
    throw new ApiError(400, "No image uploaded");
  }

  await updateSessionTitleIfNeeded({
    session,
    sourceText: `analyze dental xray ${file.originalname || ""}`,
    fallbackVerb: "Analyze",
  });

  const xray = await createXray({
    userId,
    file,
    sessionId: chatId,
  });

  const uploadMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: userId,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "xray_upload",
      xray_id: xray.id,
      filename: xray.original_filename,
    },
  });

  const analysis = await runAnalysisPipeline({
    xray,
    generatedBy: userId,
  });

  const report = analysis.report;

  // Gate #4 (chat DB write): validate every finding one more time before
  // persisting the chat message. Zero-leak policy: if anything slipped past
  // the earlier gates, fail loudly rather than stamp it into the chat log.
  const storedFindings = Array.isArray(report.payload.findings)
    ? report.payload.findings
    : [];
  for (const f of storedFindings) {
    if (!isProductionDetection(f)) {
      throw new ApiError(
        500,
        "AI pipeline integrity error: non-production finding reached chat-message gate"
      );
    }
  }

  const reportMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "analysis_report",
      xray_id: xray.id,
      ai_run_id: analysis.ai_run_id,
      report_id: report.id,
      title: report.payload.title,
      summary: analysis.summary,
      findings: storedFindings,
      // URL-prefix root-cause fix: store relative-to-API paths only.
      // Frontend `toApiUrl` prepends `VITE_API_BASE_URL` (which already ends
      // with `/api`). Embedding `/api/...` here caused `/api/api/...` 404s.
      annotated_image_url: `/reports/${report.id}/annotated-image`,
      pdf_export_url: `/reports/${report.id}/pdf`,
      disclaimer: report.payload.disclaimer,
    },
  });

  const exportMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "analysis_export",
      report_id: report.id,
      annotated_image_url: `/reports/${report.id}/annotated-image`,
      pdf_export_url: `/reports/${report.id}/pdf`,
      note: "You can review the annotated output, download the PDF summary, and continue asking questions about this analysis.",
    },
  });

  await touchSession(session);

  return {
    xray_id: xray.id,
    ai_run_id: analysis.ai_run_id,
    report_id: report.id,
    detections: analysis.detections,
    summary: analysis.summary,
    upload_message: uploadMessage,
    report_message: reportMessage,
    export_message: exportMessage,
  };
};

const createAgentMessage = async ({ chatId, userId, question }) => {
  const session = await getChatSession({ chatId, userId });
  await updateSessionTitleIfNeeded({
    session,
    sourceText: question,
    fallbackVerb: "Discuss",
  });

  const userMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: userId,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "text",
      text: question,
    },
  });

  const sessionMessages = await listMessagesBySessionId({ sessionId: chatId });
  const analysisMessages = sessionMessages
    .filter((message) => message.content?.type === "analysis_report")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  let detections = [];
  let report = null;

  if (analysisMessages.length > 0) {
    const latestAnalysis = analysisMessages[0];

    if (Array.isArray(latestAnalysis.content.findings)) {
      detections = latestAnalysis.content.findings;
    }

    if (latestAnalysis.content.xray_id) {
      report = await getLatestReportForXray({
        xrayId: latestAnalysis.content.xray_id,
        userId,
      });
    }
  }

  // Phase 2: build chat history window (excluding the just-inserted user turn
  // so it isn't duplicated alongside the explicit `question` field).
  const chatHistory = buildChatHistoryWindow(
    sessionMessages,
    userId,
    userMessage?.id ?? null
  );

  const assistantReply = await buildMockAgentReply({
    question,
    detections,
    report,
    chatHistory,
  });

  const assistantMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "text",
      text: assistantReply,
      report_id: report?.id || null,
    },
  });

  await touchSession(session);

  return {
    user_message: userMessage,
    assistant_message: assistantMessage,
  };
};

// Shared helper: load the latest analysis context (detections + report) for
// a given chat session. Used by both the JSON assistant-message handler and
// the SSE chat-stream handler so the chatbot has access to the user's last
// X-ray analysis even on the streaming code path.
//
// Fallback order:
//   1. Latest `analysis_report` chat message in this session
//   2. Any report row joined to an xray whose session_id matches this chat
//      (covers edge cases where the message record was lost but the report
//      + detections are still present in the DB).
const findReportByChatSession = async ({ chatId, userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT r.id AS report_id, r.xray_id
    FROM reports r
    JOIN xrays x ON x.id = r.xray_id
    WHERE x.session_id = :chatId AND x.patient_id = :userId
    ORDER BY r.id DESC
    LIMIT 1
    `,
    { replacements: { chatId, userId } }
  );
  return rows.length ? rows[0] : null;
};

const loadLatestAnalysisForChat = async ({ chatId, userId }) => {
  await getChatSession({ chatId, userId });

  const sessionMessages = await listMessagesBySessionId({ sessionId: chatId });
  const analysisMessages = sessionMessages
    .filter((message) => message.content?.type === "analysis_report")
    .sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

  let detections = [];
  let report = null;

  if (analysisMessages.length > 0) {
    const latestAnalysis = analysisMessages[0];
    if (Array.isArray(latestAnalysis.content.findings)) {
      detections = latestAnalysis.content.findings;
    }
    if (latestAnalysis.content.xray_id) {
      report = await getLatestReportForXray({
        xrayId: latestAnalysis.content.xray_id,
        userId,
      });
    }
  }

  // Fallback: no chat message, but the DB may still hold a report. Use it.
  if (!report) {
    const fallback = await findReportByChatSession({ chatId, userId });
    if (fallback) {
      try {
        report = await getLatestReportForXray({
          xrayId: fallback.xray_id,
          userId,
        });
        if (!detections.length && Array.isArray(report?.payload?.findings)) {
          detections = report.payload.findings;
        }
      } catch (err) {
        console.warn(
          `[AI] DB fallback report lookup failed for chat_id=${chatId}: ${err.message}`
        );
      }
    }
  }

  // Gate: the chatbot must only reason over production-grade findings.
  // Weak/bbox-only detections are stripped here so the RAG call never sees
  // them, even if older rows exist in the DB.
  detections = Array.isArray(detections)
    ? detections.filter(isProductionDetection)
    : [];

  const chatHistory = buildChatHistoryWindow(sessionMessages, userId, null);
  return { detections, report, chatHistory };
};

module.exports = {
  createChatSession,
  getUserChats,
  archiveChatSession,
  createMessage,
  getChatMessages,
  analyzeXray,
  createAgentMessage,
  loadLatestAnalysisForChat,
};
