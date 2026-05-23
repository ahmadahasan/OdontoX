const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  analyzeXray,
  createAgentMessage,
  loadLatestAnalysisForChat,
} = require("../chats/chat.service");
const { insertMessageRecord } = require("../messages/message.store");
const {
  getAiRunById,
  getAiRunDetections,
  getAiRunFindings,
  analyzeXrayById,
  getLatestResultForXray,
} = require("./ai.service");
// Phase 3A — AI treatment-plan suggestion (advisory; not a prescription).
const {
  getAiTreatmentPlanSuggestion,
} = require("./providers/treatment-plan.provider");
// Phase 3B — Scheduling chat (read-only agent).
const {
  getSchedulingReply,
} = require("./providers/scheduling.provider");
const { User } = require("../../models");
const { bookAppointment } = require("../../services/appointment-booking.service");
// Phase 4c — HMAC booking-grant token for identity propagation.
const { createBookingGrantToken } = require("../../utils/hmac-token");

const analyzeXrayHandler = asyncHandler(async (req, res) => {
  const { chatId } = req.params;

  if (!req.file) {
    throw new ApiError(400, "No image uploaded");
  }

  const data = await analyzeXray({
    chatId,
    userId: req.user.id,
    file: req.file,
  });

  res.status(201).json({
    success: true,
    message: "X-ray analyzed successfully",
    data,
  });
});

const createAssistantMessageHandler = asyncHandler(async (req, res) => {
  const { chatId } = req.params;
  const { question } = req.body;

  if (!question) {
    throw new ApiError(400, "Question is required");
  }

  const data = await createAgentMessage({
    chatId,
    userId: req.user.id,
    question,
  });

  res.status(201).json({
    success: true,
    message: "Assistant replied successfully",
    data,
  });
});

const getAiRun = asyncHandler(async (req, res) => {
  const { runId } = req.params;
  const data = await getAiRunById({
    runId,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "AI run fetched successfully",
    data,
  });
});

const getDetections = asyncHandler(async (req, res) => {
  const { runId } = req.params;
  const data = await getAiRunDetections({
    runId,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "AI detections fetched successfully",
    data,
  });
});

const analyzeStoredXray = asyncHandler(async (req, res) => {
  const { xray_id } = req.body;

  if (!xray_id) {
    throw new ApiError(400, "xray_id is required");
  }

  const data = await analyzeXrayById({
    xrayId: xray_id,
    userId: req.user.id,
  });

  res.status(201).json({
    success: true,
    message: "AI analysis completed successfully",
    data,
  });
});

const getXrayResults = asyncHandler(async (req, res) => {
  const data = await getLatestResultForXray({
    xrayId: req.params.id,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "X-ray results fetched successfully",
    data,
  });
});

// Phase 3A: POST /api/ai/treatment-plan
// Body: { ai_run_id?: number, detections?: Array<{condition_name, ...}>, patient_age?: number }
// At least one of `ai_run_id` or `detections` must be provided.
//
// Access control:
//   - When `ai_run_id` is given, detections are fetched via `getAiRunDetections`,
//     which internally calls `getAiRunById` — that helper enforces
//     `WHERE x.patient_id = :userId` in SQL. Foreign run IDs return 404.
//   - When `detections` is given inline, no DB read happens; the caller has
//     already produced the data they want analyzed (advisory output).
//
// Output is advisory only. It is NOT persisted into MySQL `treatment_plans`
// (that requires dentist confirmation; out of scope for P3A).
const generateTreatmentPlanHandler = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const aiRunIdRaw = body.ai_run_id;
  const inlineDetections = body.detections;
  const patientAgeRaw = body.patient_age;

  let detections;
  if (aiRunIdRaw !== undefined && aiRunIdRaw !== null && aiRunIdRaw !== "") {
    const runId = Number(aiRunIdRaw);
    if (!Number.isFinite(runId) || runId <= 0) {
      throw new ApiError(400, "ai_run_id must be a positive integer");
    }
    // Prefer the report findings (which include normalized bbox + polygon
    // points) over the bare SQL `detections` rows so the Python treatment-
    // plan endpoint can compute area-weighted severity. `getAiRunFindings`
    // gracefully degrades to SQL detections if no matching report exists.
    detections = await getAiRunFindings({
      runId,
      userId: req.user.id,
    });
  } else if (Array.isArray(inlineDetections)) {
    detections = inlineDetections;
  } else {
    throw new ApiError(
      400,
      "Either ai_run_id (number) or detections (array) is required"
    );
  }

  const patientAge =
    patientAgeRaw != null && patientAgeRaw !== ""
      ? Number(patientAgeRaw)
      : null;

  const data = await getAiTreatmentPlanSuggestion({
    detections,
    patientAge: Number.isFinite(patientAge) ? patientAge : null,
  });

  res.status(200).json({
    success: true,
    message: "Treatment plan generated successfully",
    data,
  });
});

// Phase 6.3: POST /api/ai/chat-stream
// Streams RAG response as SSE events. Falls back to non-streaming if STREAM_RAG=false.
const { streamDentalAssistantReply } = require("./providers/chatbot.provider");

const summarizeHistoryRoles = (history) =>
  Array.isArray(history) ? history.slice(-2).map((turn) => turn && turn.role ? turn.role : "unknown") : [];

const extractSseText = (buffer) => {
  if (!buffer) return "";
  return buffer
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data: "))
    .map((line) => line.slice(6))
    .filter((data) => data && data !== "[DONE]")
    .join("")
    .replace(/\\n/g, "\n")
    .trim();
};

const chatStreamHandler = asyncHandler(async (req, res) => {
  const {
    question,
    chat_history: chatHistory,
    chat_id: chatIdRaw,
  } = req.body || {};

  if (!question || !question.trim()) {
    throw new ApiError(400, "question is required");
  }

  // When chat_id is provided, load the latest X-ray analysis context from the
  // DB so the streaming chatbot can answer questions like "explain my x-ray"
  // or "summarize the findings". Without this lookup the streaming path had
  // no access to stored AI results.
  let detections = [];
  let report = null;
  let serverHistory = null;
  const chatId = Number(chatIdRaw);
  let persistedUserMessage = null;
  if (Number.isFinite(chatId) && chatId > 0) {
    try {
      const ctx = await loadLatestAnalysisForChat({
        chatId,
        userId: req.user.id,
      });
      detections = ctx.detections;
      report = ctx.report;
      serverHistory = ctx.chatHistory;
    } catch (err) {
      // Treat "no session" / "no analysis yet" as soft failures: the chatbot
      // still streams a general answer. Hard auth/perm errors propagate.
      if (err && err.statusCode && err.statusCode >= 500) throw err;
      console.warn(
        `[AI Stream] No analysis context for chat_id=${chatId}: ${err && err.message}`
      );
    }
  }

  const clientHistory = Array.isArray(chatHistory) ? chatHistory : [];
  const effectiveHistory =
    Array.isArray(serverHistory) && serverHistory.length > 0 ? serverHistory : clientHistory;

  console.info(
    "[AI Stream] context",
    {
      chat_id: Number.isFinite(chatId) && chatId > 0 ? chatId : null,
      client_history_len: clientHistory.length,
      client_last_roles: summarizeHistoryRoles(clientHistory),
      server_history_len: Array.isArray(serverHistory) ? serverHistory.length : 0,
      server_last_roles: summarizeHistoryRoles(serverHistory),
      effective_history_len: effectiveHistory.length,
      effective_last_roles: summarizeHistoryRoles(effectiveHistory),
    }
  );

  const stream = await streamDentalAssistantReply({
    question: question.trim(),
    chatHistory: effectiveHistory,
    detections,
    report,
  });

  if (!stream) {
    throw new ApiError(503, "Streaming not available (STREAM_RAG=false or Python gateway down)");
  }

  if (Number.isFinite(chatId) && chatId > 0) {
    persistedUserMessage = await insertMessageRecord({
      channel: "support",
      senderId: req.user.id,
      receiverId: req.user.id,
      sessionId: chatId,
      payload: {
        type: "text",
        text: question.trim(),
      },
    });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      sseBuffer += text;
      res.write(text);
    }
  } catch (err) {
    console.warn("[AI Stream] Stream interrupted:", err.message);
  } finally {
    const assistantText = extractSseText(sseBuffer);
    if (persistedUserMessage && assistantText) {
      try {
        await insertMessageRecord({
          channel: "support",
          receiverId: req.user.id,
          sessionId: chatId,
          payload: {
            type: "text",
            text: assistantText,
            report_id: report?.id || null,
          },
        });
      } catch (err) {
        console.warn("[AI Stream] Failed to persist streamed assistant message:", err.message);
      }
    }
    res.end();
  }
});

// Phase 3B/4c: POST /api/ai/scheduling-chat
// Body: { message: string }
// Sends patient message to the scheduling agent.
// Generates an HMAC booking-grant token (P4c) so the agent can book on behalf of this patient.
const schedulingChatHandler = asyncHandler(async (req, res) => {
  const { message, patient_location, location_permission_state } = req.body || {};

  if (!message || !message.trim()) {
    throw new ApiError(400, "message is required");
  }

  const user = await User.findByPk(req.user.id, {
    attributes: ["id", "full_name", "phone"],
  });

  const bookingGrantToken = createBookingGrantToken({ patientUserId: req.user.id });
  let patientLocation = null;
  if (patient_location) {
    const latitude = Number(patient_location.latitude);
    const longitude = Number(patient_location.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw new ApiError(400, "latitude must be between -90 and 90");
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new ApiError(400, "longitude must be between -180 and 180");
    }
    patientLocation = { latitude, longitude };
  }

  const reply = await getSchedulingReply({
    message: message.trim(),
    patientPhone: user?.phone || null,
    patientName: user?.full_name || null,
    bookingGrantToken,
    patientLocation,
    locationPermissionState: ["granted", "denied", "manual", "unknown"].includes(location_permission_state)
      ? location_permission_state
      : "unknown",
  });

  res.status(200).json({
    success: true,
    data: { reply },
  });
});

// POST /api/ai/scheduling-book
// Patient Scheduling Assistant booking path. This intentionally skips the
// Treatment Plan OTP requirement while reusing the same slot validation and
// race-safe booking service.
const schedulingBookHandler = asyncHandler(async (req, res) => {
  const { slot_id, dentist_id } = req.body || {};

  if (!slot_id) {
    throw new ApiError(400, "slot_id is required");
  }

  if (!dentist_id) {
    throw new ApiError(400, "dentist_id is required");
  }

  const data = await bookAppointment({
    actorId: req.user.id,
    payload: {
      slot_id,
      dentist_id,
    },
    requireOtp: false,
  });

  res.status(201).json({
    success: true,
    message: "Scheduling appointment booked successfully",
    data,
  });
});

module.exports = {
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
};
