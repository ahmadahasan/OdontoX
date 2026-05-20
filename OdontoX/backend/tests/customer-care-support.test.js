"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const { afterEach, beforeEach, describe, it } = require("node:test");

const express = require("express");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const PY_CLIENT_PATH = path.join(ROOT, "src/integration/python-ai.client.js");

let feedbackRows;
let pythonReplies;

const makeRow = (payload) => ({
  ...payload,
  toJSON() {
    return { ...payload };
  },
});

function installMocks() {
  process.env.JWT_SECRET = "test-secret-with-enough-length-for-customer-care";
  feedbackRows = [];
  pythonReplies = [];

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      CustomerCareFeedback: {
        async create(payload) {
          const row = makeRow({ id: feedbackRows.length + 1, ...payload });
          feedbackRows.push(row);
          return row;
        },
        async findAll() {
          return feedbackRows.slice().sort((a, b) => Number(b.id) - Number(a.id));
        },
      },
      Role: {},
      User: {
        async findByPk(id) {
          if (Number(id) === 1) {
            return { id: 1, role: { name: "admin" } };
          }
          return { id, role: { name: "patient" } };
        },
      },
    },
  };

  require.cache[PY_CLIENT_PATH] = {
    id: PY_CLIENT_PATH,
    filename: PY_CLIENT_PATH,
    loaded: true,
    exports: {
      customerCareChatViaPython: async ({ message }) => {
        const queued = pythonReplies.shift();
        if (queued instanceof Error) throw queued;
        if (queued) return queued;
        const isArabic = /[\u0600-\u06FF]/.test(message);
        return {
          reply: isArabic ? "يمكنك تسجيل الدخول من صفحة الدخول." : "You can log in from the login page.",
          in_scope: true,
          language: isArabic ? "ar" : "en",
          feedback_detected: false,
          feedback_reason: "",
        };
      },
    },
  };

  [
    "src/modules/support/providers/website-assistant.provider.js",
    "src/modules/support/customer-care-feedback.service.js",
    "src/modules/support/public-support.controller.js",
    "src/modules/support/support.routes.js",
    "src/modules/admin/admin.service.js",
    "src/modules/admin/admin.controller.js",
    "src/modules/admin/admin.routes.js",
  ].forEach((relativePath) => {
    delete require.cache[path.join(ROOT, relativePath)];
  });
}

function createServer() {
  const supportRoutes = require("../src/modules/support/support.routes");
  const adminRoutes = require("../src/modules/admin/admin.routes");
  const errorMiddleware = require("../src/middlewares/error.middleware");
  const app = express();
  app.use(express.json());
  app.use("/support", supportRoutes);
  app.use("/admin", adminRoutes);
  app.use(errorMiddleware);
  return http.createServer(app);
}

async function request(server, method, urlPath, body, token = null) {
  return new Promise((resolve, reject) => {
    const address = server.address();
    const payload = body ? JSON.stringify(body) : "";
    const headers = {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(payload),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: address.port,
        path: urlPath,
        method,
        headers,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null });
        });
      },
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function withServer(fn) {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await fn(server);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const adminToken = () => jwt.sign({ id: 1, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "1h" });
const patientToken = () => jwt.sign({ id: 2, role: "patient" }, process.env.JWT_SECRET, { expiresIn: "1h" });

beforeEach(installMocks);
afterEach(() => {
  [
    MODELS_PATH,
    PY_CLIENT_PATH,
    path.join(ROOT, "src/modules/support/providers/website-assistant.provider.js"),
    path.join(ROOT, "src/modules/support/customer-care-feedback.service.js"),
    path.join(ROOT, "src/modules/support/public-support.controller.js"),
    path.join(ROOT, "src/modules/support/support.routes.js"),
    path.join(ROOT, "src/modules/admin/admin.service.js"),
    path.join(ROOT, "src/modules/admin/admin.controller.js"),
    path.join(ROOT, "src/modules/admin/admin.routes.js"),
  ].forEach((modulePath) => delete require.cache[modulePath]);
});

describe("customer care public support chatbot", () => {
  it("returns concise English OdontoX support replies", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/support/public/chat", {
        message: "How do I reset my OdontoX password?",
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.language, "en");
      assert.match(res.body.data.text, /login page|password/i);
      assert.ok(res.body.data.text.length < 220);
    });
  });

  it("returns Arabic replies for Arabic OdontoX questions", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/support/public/chat", {
        message: "كيف أسجل الدخول في OdontoX؟",
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.language, "ar");
      assert.match(res.body.data.text, /تسجيل|الدخول|صفحة/);
    });
  });

  it("uses a fixed refusal for out-of-scope questions", async () => {
    pythonReplies.push({
      reply: "The capital is Paris.",
      in_scope: false,
      language: "en",
      feedback_detected: false,
      feedback_reason: "",
    });

    await withServer(async (server) => {
      const res = await request(server, "POST", "/support/public/chat", {
        message: "What is the capital of France?",
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.text, "I can only help with OdontoX website and app questions.");
      assert.equal(res.body.data.in_scope, false);
    });
  });

  it("stores detected criticism and suggestions as customer-care feedback", async () => {
    pythonReplies.push({
      reply: "Thanks for telling us. I can help you find the right OdontoX page.",
      in_scope: true,
      language: "en",
      feedback_detected: true,
      feedback_reason: "complaint",
    });

    await withServer(async (server) => {
      const res = await request(server, "POST", "/support/public/chat", {
        message: "The signup page is confusing and should be improved.",
        page_context: "/signup",
      });

      assert.equal(res.status, 200);
      assert.equal(feedbackRows.length, 1);
      assert.equal(feedbackRows[0].source, "customer_care");
      assert.equal(feedbackRows[0].page_context, "/signup");
      assert.match(feedbackRows[0].user_message, /confusing/);
      assert.match(feedbackRows[0].bot_reply, /OdontoX team/);
    });
  });

  it("keeps Arabic platform criticism in scope and stores it", async () => {
    pythonReplies.push({
      reply: "أقدر أساعدك فقط في أسئلة متعلقة بمنصة OdontoX.",
      in_scope: false,
      language: "ar",
      feedback_detected: true,
      feedback_reason: "ux_negative_feedback",
    });

    await withServer(async (server) => {
      const res = await request(server, "POST", "/support/public/chat", {
        message: "الواجهة بطيئة ومش واضحة",
        page_context: "/",
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.in_scope, true);
      assert.equal(res.body.data.language, "ar");
      assert.match(res.body.data.text, /شكرًا لملاحظتك/);
      assert.equal(feedbackRows.length, 1);
      assert.equal(feedbackRows[0].source, "customer_care");
      assert.equal(feedbackRows[0].language, "ar");
      assert.equal(feedbackRows[0].feedback_reason, "ux_negative_feedback");
      assert.match(feedbackRows[0].user_message, /بطيئة/);
    });
  });

  it("stores English negative product feedback from semantic model classification", async () => {
    pythonReplies.push({
      reply: "Thanks for the feedback.",
      in_scope: true,
      language: "en",
      feedback_detected: true,
      feedback_reason: "frustration",
    });

    await withServer(async (server) => {
      const res = await request(server, "POST", "/support/public/chat", {
        message: "This app feels hard to use on the signup screen.",
        page_context: "/signup",
      });

      assert.equal(res.status, 200);
      assert.match(res.body.data.text, /OdontoX team/);
      assert.equal(feedbackRows.length, 1);
      assert.equal(feedbackRows[0].feedback_reason, "frustration");
    });
  });

  it("stores improvement suggestions detected by the model", async () => {
    pythonReplies.push({
      reply: "Thanks for the suggestion.",
      in_scope: true,
      language: "en",
      feedback_detected: true,
      feedback_reason: "improvement_suggestion",
    });

    await withServer(async (server) => {
      const res = await request(server, "POST", "/support/public/chat", {
        message: "It would be better if OdontoX showed the next appointment step more clearly.",
        page_context: "/treatment-plan",
      });

      assert.equal(res.status, 200);
      assert.equal(feedbackRows.length, 1);
      assert.equal(feedbackRows[0].page_context, "/treatment-plan");
      assert.equal(feedbackRows[0].feedback_reason, "improvement_suggestion");
    });
  });

  it("requires admin access for customer-care feedback listing", async () => {
    feedbackRows.push(makeRow({
      id: 1,
      user_message: "This is broken",
      bot_reply: "Thanks for telling us.",
      source: "customer_care",
      page_context: "/",
      language: "en",
      feedback_reason: "bug",
      created_at: new Date(),
    }));

    await withServer(async (server) => {
      const noToken = await request(server, "GET", "/admin/customer-care-feedback");
      assert.equal(noToken.status, 401);

      const wrongRole = await request(server, "GET", "/admin/customer-care-feedback", null, patientToken());
      assert.equal(wrongRole.status, 403);

      const admin = await request(server, "GET", "/admin/customer-care-feedback", null, adminToken());
      assert.equal(admin.status, 200);
      assert.equal(admin.body.data.length, 1);
      assert.equal(admin.body.data[0].source, "customer_care");
    });
  });
});
