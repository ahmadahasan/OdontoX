"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const CHAT_SERVICE_PATH = path.join(ROOT, "src/modules/chats/chat.service.js");
const DB_PATH = path.join(ROOT, "src/config/db.js");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const XRAY_SERVICE_PATH = path.join(ROOT, "src/modules/xrays/xray.service.js");
const AI_SERVICE_PATH = path.join(ROOT, "src/modules/ai/ai.service.js");
const REPORT_SERVICE_PATH = path.join(ROOT, "src/modules/reports/report.service.js");
const AGENT_SERVICE_PATH = path.join(ROOT, "src/modules/ai/agent.service.js");
const MESSAGE_STORE_PATH = path.join(ROOT, "src/modules/messages/message.store.js");

let queuedRows;
let storedMessages;
let insertedMessages;

const clearModule = (modulePath) => {
  delete require.cache[modulePath];
};

const makeSession = () => ({
  id: 77,
  title: "X-ray chat",
  created_at: new Date(),
  last_message_at: new Date(),
  is_pinned: false,
  update: async () => {},
});

const makeReportRow = ({ findings = [], summary = "The model flagged one potential finding." } = {}) => ({
  id: 44,
  xray_id: 55,
  generated_by: 10,
  report_text: JSON.stringify({
    summary,
    findings,
  }),
  patient_id: 10,
  session_id: 77,
});

const makeFinding = (overrides = {}) => ({
  condition_name: "Caries",
  confidence: 0.91,
  points: [
    [0.1, 0.1],
    [0.2, 0.1],
    [0.2, 0.2],
  ],
  mask_source: "real_segmentation",
  ...overrides,
});

function installMocks() {
  queuedRows = [];
  storedMessages = [];
  insertedMessages = [];

  require.cache[DB_PATH] = {
    id: DB_PATH,
    filename: DB_PATH,
    loaded: true,
    exports: {
      query: async () => [queuedRows.shift() || []],
    },
  };

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      ChatSession: {
        findOne: async () => makeSession(),
        findAll: async () => [],
      },
      Message: {
        count: async () => storedMessages.length,
      },
    },
  };

  require.cache[XRAY_SERVICE_PATH] = {
    id: XRAY_SERVICE_PATH,
    filename: XRAY_SERVICE_PATH,
    loaded: true,
    exports: { createXray: async () => ({}) },
  };

  require.cache[AI_SERVICE_PATH] = {
    id: AI_SERVICE_PATH,
    filename: AI_SERVICE_PATH,
    loaded: true,
    exports: { runAnalysisPipeline: async () => ({}) },
  };

  require.cache[REPORT_SERVICE_PATH] = {
    id: REPORT_SERVICE_PATH,
    filename: REPORT_SERVICE_PATH,
    loaded: true,
    exports: { getLatestReportForXray: async () => ({}) },
  };

  require.cache[AGENT_SERVICE_PATH] = {
    id: AGENT_SERVICE_PATH,
    filename: AGENT_SERVICE_PATH,
    loaded: true,
    exports: { buildMockAgentReply: async () => "assistant reply" },
  };

  require.cache[MESSAGE_STORE_PATH] = {
    id: MESSAGE_STORE_PATH,
    filename: MESSAGE_STORE_PATH,
    loaded: true,
    exports: {
      insertMessageRecord: async ({ payload, sessionId, receiverId }) => {
        const message = {
          id: 1000 + insertedMessages.length,
          sender_type: "assistant",
          session_id: Number(sessionId),
          receiver_id: Number(receiverId),
          content: payload,
        };
        insertedMessages.push(message);
        storedMessages.push(message);
        return message;
      },
      listMessagesBySessionId: async () => storedMessages,
    },
  };

  clearModule(CHAT_SERVICE_PATH);
}

function loadService() {
  return require(CHAT_SERVICE_PATH);
}

beforeEach(() => {
  installMocks();
});

afterEach(() => {
  [
    CHAT_SERVICE_PATH,
    DB_PATH,
    MODELS_PATH,
    XRAY_SERVICE_PATH,
    AI_SERVICE_PATH,
    REPORT_SERVICE_PATH,
    AGENT_SERVICE_PATH,
    MESSAGE_STORE_PATH,
  ].forEach(clearModule);
});

describe("Patient X-ray recommendations", () => {
  it("generates caries-specific recommendations with priority", async () => {
    queuedRows.push([makeReportRow({ findings: [makeFinding({ condition_name: "Caries" })] })]);
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "en",
    });

    assert.equal(message.content.type, "xray_recommendations");
    assert.equal(message.content.language, "en");
    assert.equal(message.content.sections[0].title, "What the AI noticed");
    const text = JSON.stringify(message.content);
    assert.match(text, /Possible tooth decay/);
    assert.match(text, /Brush your teeth 3 times daily/);
    assert.match(text, /Reduce sugary foods and drinks/);
    assert.match(text, /Priority: Dental visit recommended soon/);
    assert.equal(
      message.content.disclaimer,
      "These recommendations support—but do not replace—a dentist’s examination."
    );
  });

  it("generates filling-specific recommendations", async () => {
    queuedRows.push([
      makeReportRow({
        findings: [
          makeFinding({ condition_name: "Filling", confidence: 0.85 }),
          makeFinding({ condition_name: "Dental Filling", confidence: 0.83 }),
        ],
      }),
    ]);
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "en",
    });
    const text = JSON.stringify(message.content);

    assert.match(text, /Existing dental fillings were detected/);
    assert.match(text, /Keep the area around the filling clean/);
    assert.match(text, /pain while chewing/);
    assert.match(text, /Priority: Routine follow-up/);
  });

  it("generates impacted-tooth recommendations", async () => {
    queuedRows.push([makeReportRow({ findings: [makeFinding({ condition_name: "Impacted Tooth" })] })]);
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "en",
    });
    const text = JSON.stringify(message.content);

    assert.match(text, /possible impacted tooth/i);
    assert.match(text, /Consult a dentist or orthodontist/);
    assert.match(text, /jaw discomfort/);
  });

  it("generates Arabic recommendations with required section titles", async () => {
    queuedRows.push([makeReportRow({ findings: [makeFinding({ condition_name: "تسوس" })] })]);
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "ar",
    });

    assert.equal(message.content.language, "ar");
    assert.deepEqual(
      message.content.sections.map((section) => section.title),
      [
        "ما الذي لاحظه الذكاء الاصطناعي",
        "ماذا يُنصح أن تفعل الآن",
        "متى يجب زيارة طبيب الأسنان",
        "كيفية العناية بأسنانك",
        "تذكيرات مهمة",
      ]
    );
    assert.match(JSON.stringify(message.content), /ظهر احتمال وجود تسوس/);
    assert.match(JSON.stringify(message.content), /نظف أسنانك 3 مرات يوميًا/);
    assert.equal(
      message.content.disclaimer,
      "هذه التوصيات تساعدك على فهم النتيجة، لكنها لا تغني عن فحص طبيب الأسنان."
    );
  });

  it("groups repeated findings and keeps the AI noticed summary concise", async () => {
    queuedRows.push([
      makeReportRow({
        findings: [
          makeFinding({ condition_name: "Filling", confidence: 0.85 }),
          makeFinding({ condition_name: "Filling", confidence: 0.83 }),
          makeFinding({ condition_name: "Filling", confidence: 0.82 }),
          makeFinding({ condition_name: "Caries", confidence: 0.81 }),
          makeFinding({ condition_name: "Caries", confidence: 0.8 }),
          makeFinding({ condition_name: "Impacted", confidence: 0.78 }),
          makeFinding({ condition_name: "Root Canal", confidence: 0.77 }),
          makeFinding({ condition_name: "Bone Loss", confidence: 0.76 }),
          makeFinding({ condition_name: "Unknown Label", confidence: 0.75 }),
        ],
      }),
    ]);
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "en",
    });
    const noticed = message.content.sections[0].items;
    const text = JSON.stringify(message.content);

    assert.ok(noticed.length <= 5);
    assert.match(text, /Existing dental fillings were detected/);
    assert.match(text, /Possible tooth decay was detected in multiple areas/);
    assert.doesNotMatch(text, /Filling.*Filling.*Filling/s);
  });

  it("returns preventive oral-care guidance when no findings exist", async () => {
    queuedRows.push([makeReportRow({ findings: [], summary: "No high-confidence findings." })]);
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "en",
    });

    const text = JSON.stringify(message.content);
    assert.match(text, /did not flag high-confidence findings/);
    assert.match(JSON.stringify(message.content), /regular dental checkup/);
    assert.match(text, /Priority: Routine follow-up/);
  });

  it("prevents duplicate recommendation messages for the same report", async () => {
    storedMessages.push({
      id: 501,
      sender_type: "assistant",
      content: {
        type: "xray_recommendations",
        report_id: 44,
        xray_id: 55,
        language: "en",
        sections: [],
        disclaimer: "These recommendations support—but do not replace—a dentist’s examination.",
      },
    });
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "en",
    });

    assert.equal(message.id, 501);
    assert.equal(insertedMessages.length, 0);
  });

  it("rejects reports outside the owned chat/session", async () => {
    queuedRows.push([]);
    const service = loadService();

    await assert.rejects(
      () =>
        service.generateXrayRecommendationsForChat({
          chatId: 77,
          userId: 10,
          reportId: 44,
          language: "en",
        }),
      /Report not found for this chat/
    );
  });

  it("does not include medication names, dosages, or final diagnosis claims", async () => {
    queuedRows.push([makeReportRow({ findings: [makeFinding()] })]);
    const service = loadService();

    const message = await service.generateXrayRecommendationsForChat({
      chatId: 77,
      userId: 10,
      reportId: 44,
      language: "en",
    });
    const text = JSON.stringify(message.content).toLowerCase();

    assert.doesNotMatch(text, /amoxicillin|ibuprofen|antibiotic|prescription|\b\d+\s*mg\b/);
    assert.doesNotMatch(text, /final diagnosis|confirmed diagnosis|definitely|you have/);
  });

  it("sanitizer removes unsafe medication and dosage language", () => {
    const service = loadService();
    const payload = service.sanitizeRecommendationPayload({
      type: "xray_recommendations",
      report_id: 44,
      xray_id: 55,
      language: "en",
      sections: [
        {
          title: "Important reminders",
          items: ["Take amoxicillin 500 mg twice daily."],
        },
      ],
    });

    const text = JSON.stringify(payload).toLowerCase();
    assert.doesNotMatch(text, /amoxicillin|500 mg|twice daily/);
    assert.match(text, /contact a dentist/);
  });
});
