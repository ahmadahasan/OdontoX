"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const DB_PATH = path.join(ROOT, "src/config/db.js");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const AI_SERVICE_PATH = path.join(ROOT, "src/modules/ai/ai.service.js");
const YOLO_PROVIDER_PATH = path.join(ROOT, "src/modules/ai/providers/yolo.provider.js");
const DETECTION_CONSTANTS_PATH = path.join(ROOT, "src/modules/ai/detection-constants.js");
const DOCTOR_AI_SERVICE_PATH = path.join(ROOT, "src/modules/doctor-ai/doctor-ai.service.js");
const DOCTOR_CHAT_PROVIDER_PATH = path.join(ROOT, "src/modules/doctor-ai/doctor-chatbot.provider.js");
const MESSAGE_STORE_PATH = path.join(ROOT, "src/modules/messages/message.store.js");

let analyses;
let feedbackRows;
let chatSessions;
let messages;
let createdAnalyses;
let createdFeedback;
let sqlStatements;

const makeModel = (values) => ({
  ...values,
  async update(nextValues) {
    Object.assign(this, nextValues);
  },
  toJSON() {
    const { update, toJSON, ...plain } = this;
    return plain;
  },
});

function installMocks() {
  analyses = [];
  feedbackRows = [];
  chatSessions = [];
  messages = [];
  createdAnalyses = [];
  createdFeedback = [];
  sqlStatements = [];

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      DoctorAiAnalysis: {
        async create(payload) {
          const row = makeModel({ id: analyses.length + 1, ...payload });
          analyses.push(row);
          createdAnalyses.push(payload);
          return row;
        },
        async findOne({ where }) {
          const rows = analyses.filter((row) => Number(row.doctor_id) === Number(where.doctor_id));
          if (where.id != null) {
            return rows.find((row) => Number(row.id) === Number(where.id)) || null;
          }
          return rows.sort((a, b) => Number(b.id) - Number(a.id))[0] || null;
        },
        async findAll({ where }) {
          return analyses.filter((row) => Number(row.doctor_id) === Number(where.doctor_id));
        },
      },
      DoctorAiFeedback: {
        async create(payload) {
          const row = makeModel({ id: feedbackRows.length + 1, ...payload });
          feedbackRows.push(row);
          createdFeedback.push(payload);
          return row;
        },
        async findAll() {
          return feedbackRows.map((row) => makeModel({
            ...row,
            doctor: { id: row.doctor_id, full_name: "Dr. Ada", email: "ada@example.test", phone: "+15550001" },
            analysis: analyses.find((analysis) => Number(analysis.id) === Number(row.doctor_ai_analysis_id)),
          }));
        },
        async findByPk(feedbackId) {
          const row = feedbackRows.find((feedback) => Number(feedback.id) === Number(feedbackId));
          if (!row) return null;
          return makeModel({
            ...row,
            analysis: analyses.find((analysis) => Number(analysis.id) === Number(row.doctor_ai_analysis_id)),
          });
        },
      },
      ChatSession: {
        async create(payload) {
          const row = makeModel({ id: chatSessions.length + 1, is_pinned: false, ...payload });
          chatSessions.push(row);
          return row;
        },
        async findOne({ where }) {
          return chatSessions.find((row) =>
            Number(row.id) === Number(where.id) &&
            row.type === where.type &&
            Number(row.dentist_id) === Number(where.dentist_id) &&
            row.patient_id == null &&
            row.clinic_id == null &&
            (where.status ? row.status === where.status : true)
          ) || null;
        },
        async findAll({ where }) {
          return chatSessions
            .filter((row) =>
              row.type === where.type &&
              Number(row.dentist_id) === Number(where.dentist_id) &&
              row.patient_id == null &&
              row.clinic_id == null &&
              row.status === where.status
            )
            .sort((a, b) =>
              Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)) ||
              Number(b.id) - Number(a.id)
            );
        },
      },
      Message: {},
      User: {},
      sequelize: {},
    },
  };

  require.cache[DB_PATH] = {
    id: DB_PATH,
    filename: DB_PATH,
    loaded: true,
    exports: {
      async query(sql) {
        sqlStatements.push(sql);
        if (/INSERT\s+INTO\s+ai_runs/i.test(sql)) {
          return [{ insertId: 77 }];
        }
        return [{}];
      },
    },
  };

  require.cache[AI_SERVICE_PATH] = {
    id: AI_SERVICE_PATH,
    filename: AI_SERVICE_PATH,
    loaded: true,
    exports: {
      buildAnalysisSummary: (detections) => `summary for ${detections.length} production finding(s)`,
      createAnnotatedSvg: () => "uploads/analyses/doctor-ai-test.svg",
    },
  };

  require.cache[YOLO_PROVIDER_PATH] = {
    id: YOLO_PROVIDER_PATH,
    filename: YOLO_PROVIDER_PATH,
    loaded: true,
    exports: {
      runDentalDetection: async () => ({
        model_version: "test-yolo",
        detections: [
          {
            condition_name: "Caries",
            confidence: 0.91,
            x: 0.1,
            y: 0.2,
            w: 0.3,
            h: 0.4,
            points: [[0, 0], [1, 0], [1, 1]],
            mask_source: "real_segmentation",
            production: true,
          },
          {
            condition_name: "Low confidence finding",
            confidence: 0.1,
            points: [],
            production: false,
          },
        ],
      }),
    },
  };

  require.cache[DETECTION_CONSTANTS_PATH] = {
    id: DETECTION_CONSTANTS_PATH,
    filename: DETECTION_CONSTANTS_PATH,
    loaded: true,
    exports: {
      isProductionDetection: (detection) => detection.production === true,
    },
  };

  require.cache[DOCTOR_CHAT_PROVIDER_PATH] = {
    id: DOCTOR_CHAT_PROVIDER_PATH,
    filename: DOCTOR_CHAT_PROVIDER_PATH,
    loaded: true,
    exports: {
      getDoctorClinicalReply: async ({ question, analysisContext }) =>
        `Clinical reply for ${question} using analysis ${analysisContext.analysis_id}`,
    },
  };

  require.cache[MESSAGE_STORE_PATH] = {
    id: MESSAGE_STORE_PATH,
    filename: MESSAGE_STORE_PATH,
    loaded: true,
    exports: {
      insertMessageRecord: async ({ channel, senderId = null, receiverId = null, sessionId, payload, type = null }) => {
        const row = {
          id: messages.length + 1,
          channel,
          sender_id: senderId,
          receiver_id: receiverId,
          created_at: new Date(),
          session_id: Number(sessionId),
          type: type || payload?.type || "text",
          content: payload,
        };
        messages.push(row);
        return row;
      },
      listMessagesBySessionId: async ({ sessionId }) =>
        messages.filter((message) => Number(message.session_id) === Number(sessionId)),
    },
  };

  delete require.cache[DOCTOR_AI_SERVICE_PATH];
}

afterEach(() => {
  [
    MODELS_PATH,
    DB_PATH,
    AI_SERVICE_PATH,
    YOLO_PROVIDER_PATH,
    DETECTION_CONSTANTS_PATH,
    DOCTOR_CHAT_PROVIDER_PATH,
    MESSAGE_STORE_PATH,
    DOCTOR_AI_SERVICE_PATH,
  ].forEach((modulePath) => {
    delete require.cache[modulePath];
  });
});

describe("Doctor AI Phase A service", () => {
  beforeEach(installMocks);

  it("creates a doctor-owned private analysis without using patient xrays", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);

    const result = await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "test.png"),
        originalname: "test.png",
      },
    });

    assert.equal(result.doctor_id, 20);
    assert.equal(result.ai_run_id, 77);
    assert.equal(result.report_payload.type, "doctor_ai_analysis_report");
    assert.equal(result.report_payload.findings.length, 1);
    assert.equal(result.report_payload.findings[0].condition_name, "Caries");
    assert.match(result.image_url, /^\/dentists\/me\/ai\/analyses\/1\/image$/);
    assert.match(result.pdf_url, /^\/dentists\/me\/ai\/analyses\/1\/pdf$/);

    assert.equal(createdAnalyses.length, 1);
    assert.equal(createdAnalyses[0].doctor_id, 20);
    assert.equal(createdAnalyses[0].storage_path.includes("uploads"), true);
    assert.equal(sqlStatements.some((sql) => /INSERT\s+INTO\s+xrays/i.test(sql)), false);
  });

  it("does not allow a different dentist to read another doctor's analysis", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "test.png"),
        originalname: "test.png",
      },
    });

    await assert.rejects(
      () => service.getAnalysis({ doctorId: 21, analysisId: 1 }),
      /Doctor AI analysis not found/,
    );
  });

  it("submits feedback only for an analysis owned by the submitting doctor", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "test.png"),
        originalname: "test.png",
      },
    });

    const feedback = await service.createFeedback({
      doctorId: 20,
      analysisId: 1,
      feedbackText: "The caries finding is clinically useful.",
      rating: 5,
    });

    assert.equal(feedback.doctor_ai_analysis_id, 1);
    assert.equal(feedback.ai_run_id, 77);
    assert.equal(feedback.rating, 5);
    assert.equal(createdFeedback[0].doctor_id, 20);

    await assert.rejects(
      () => service.createFeedback({
        doctorId: 21,
        analysisId: 1,
        feedbackText: "Trying to access someone else's result.",
        rating: 4,
      }),
      /Doctor AI analysis not found/,
    );
  });

  it("returns admin feedback rows with admin-scoped protected image URLs", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "test.png"),
        originalname: "test.png",
      },
    });
    await service.createFeedback({
      doctorId: 20,
      analysisId: 1,
      feedbackText: "Review this model output.",
      rating: 3,
    });

    const rows = await service.listFeedbackForAdmin();

    assert.equal(rows.length, 1);
    assert.equal(rows[0].doctor.full_name, "Dr. Ada");
    assert.equal(rows[0].analysis.image_url, "/admin/doctor-ai-feedback/1/image");
    assert.equal(rows[0].analysis.annotated_image_url, "/admin/doctor-ai-feedback/1/annotated-image");
    assert.equal(rows[0].analysis.report_payload.type, "doctor_ai_analysis_report");
  });

  it("creates a doctor clinical chat reply from the owner's selected analysis", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "test.png"),
        originalname: "test.png",
      },
    });

    const response = await service.createDoctorChatReply({
      doctorId: 20,
      analysisId: 1,
      question: "Discuss the finding.",
      chatHistory: [{ role: "user", content: "Earlier question" }],
    });

    assert.equal(response.analysis_id, 1);
    assert.equal(response.ai_run_id, 77);
    assert.match(response.reply, /Clinical reply/);

    await assert.rejects(
      () => service.createDoctorChatReply({
        doctorId: 21,
        analysisId: 1,
        question: "Trying to access another dentist's analysis.",
      }),
      /Doctor AI analysis not found/,
    );
  });

  it("uses the latest owned analysis when no doctor chat analysis id is provided", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "first.png"),
        originalname: "first.png",
      },
    });
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "second.png"),
        originalname: "second.png",
      },
    });

    const response = await service.createDoctorChatReply({
      doctorId: 20,
      question: "Use my current analysis.",
    });

    assert.equal(response.analysis_id, 2);
  });

  it("persists doctor AI chat messages with owner-scoped analysis metadata", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "test.png"),
        originalname: "test.png",
      },
    });

    const chat = await service.createDoctorChatSession({
      doctorId: 20,
      analysisId: 1,
    });
    assert.equal(chat.analysis_id, 1);
    assert.equal(chat.message_count, 1);

    const response = await service.sendDoctorChatMessage({
      doctorId: 20,
      chatId: chat.id,
      analysisId: 1,
      question: "Discuss treatment reasoning.",
    });

    assert.equal(response.analysis_id, 1);
    assert.equal(response.user_message.role, "user");
    assert.equal(response.assistant_message.role, "assistant");
    assert.equal(response.assistant_message.analysis_id, 1);

    const storedMessages = await service.getDoctorChatMessages({ doctorId: 20, chatId: chat.id });
    assert.equal(storedMessages.length, 3);
    assert.equal(storedMessages[0].type, "doctor_ai_analysis");
    assert.equal(storedMessages[0].analysis_id, 1);
    assert.equal(storedMessages[1].content, "Discuss treatment reasoning.");
    assert.match(storedMessages[2].content, /Clinical reply/);
  });

  it("denies unrelated dentists access to persisted doctor AI chats", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "test.png"),
        originalname: "test.png",
      },
    });
    const chat = await service.createDoctorChatSession({ doctorId: 20, analysisId: 1 });

    await assert.rejects(
      () => service.getDoctorChatMessages({ doctorId: 21, chatId: chat.id }),
      /Doctor AI chat not found/,
    );
    await assert.rejects(
      () => service.sendDoctorChatMessage({
        doctorId: 21,
        chatId: chat.id,
        question: "Try to read another dentist chat.",
      }),
      /Doctor AI chat not found/,
    );
  });

  it("archives doctor AI chats so they are hidden from active lists", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    const chat = await service.createDoctorChatSession({ doctorId: 20 });

    await service.archiveDoctorChatSession({ doctorId: 20, chatId: chat.id });
    const activeChats = await service.listDoctorChatSessions({ doctorId: 20 });

    assert.equal(activeChats.length, 0);
  });

  it("renames and pins only the owning doctor's persisted chat", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    const first = await service.createDoctorChatSession({ doctorId: 20, title: "First chat" });
    const second = await service.createDoctorChatSession({ doctorId: 20, title: "Second chat" });

    const renamed = await service.updateDoctorChatSession({
      doctorId: 20,
      chatId: first.id,
      title: "Renamed clinical review",
    });
    assert.equal(renamed.title, "Renamed clinical review");

    const pinned = await service.pinDoctorChatSession({
      doctorId: 20,
      chatId: first.id,
      isPinned: true,
    });
    assert.equal(pinned.is_pinned, true);

    const activeChats = await service.listDoctorChatSessions({ doctorId: 20 });
    assert.equal(activeChats[0].id, first.id);
    assert.equal(activeChats[1].id, second.id);

    await assert.rejects(
      () => service.updateDoctorChatSession({
        doctorId: 21,
        chatId: first.id,
        title: "Not allowed",
      }),
      /Doctor AI chat not found/,
    );
  });

  it("uses persisted analysis metadata before latest-analysis fallback", async () => {
    const service = require(DOCTOR_AI_SERVICE_PATH);
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "first.png"),
        originalname: "first.png",
      },
    });
    const chat = await service.createDoctorChatSession({ doctorId: 20, analysisId: 1 });
    await service.createAnalysis({
      doctorId: 20,
      file: {
        path: path.join(ROOT, "uploads", "doctor-ai", "second.png"),
        originalname: "second.png",
      },
    });

    const response = await service.sendDoctorChatMessage({
      doctorId: 20,
      chatId: chat.id,
      question: "Use this chat context.",
    });

    assert.equal(response.analysis_id, 1);
  });
});
