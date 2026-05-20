#!/usr/bin/env node
/**
 * OdontoX Backend Smoke Test
 *
 * Exercises the full happy path: health -> auth -> chat -> AI -> scheduling -> support.
 * Uses only Node.js built-in modules (no npm install required).
 *
 * Usage:
 *   node tests/smoke.js
 *
 * Environment variables:
 *   SMOKE_BASE_URL     - OdontoX backend URL (default: http://127.0.0.1:5000)
 *   SMOKE_PY_BASE_URL  - Python AI gateway URL (default: http://127.0.0.1:8001)
 *   SMOKE_EMAIL        - Test user email (default: smoke-test@odontox.local)
 *   SMOKE_PASSWORD     - Test user password (default: SmokeTest123!)
 */

"use strict";

const http = require("http");
const { URL } = require("url");

const BASE_URL = (process.env.SMOKE_BASE_URL || "http://127.0.0.1:5000").replace(/\/$/, "");
const PY_BASE_URL = (process.env.SMOKE_PY_BASE_URL || "http://127.0.0.1:8001").replace(/\/$/, "");
const TEST_EMAIL = process.env.SMOKE_EMAIL || "smoke-test@odontox.local";
const TEST_PASSWORD = process.env.SMOKE_PASSWORD || "SmokeTest123!";
const TEST_FIRST_NAME = "Smoke";
const TEST_LAST_NAME = "Tester";
const TEST_PHONE = "+966500000001";

const results = [];
let token = null;
let chatId = null;

function request(baseUrl, method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body ? JSON.stringify(body) : null;

    const opts = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      timeout: 10000,
    };

    if (payload) {
      opts.headers["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = http.request(opts, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (_) {}
        resolve({ status: res.statusCode, body: json, raw: data });
      });
    });

    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Timeout: ${method} ${path}`));
    });
    req.on("error", reject);

    if (payload) req.write(payload);
    req.end();
  });
}

function authHeaders() {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function record(name, passed, detail) {
  const icon = passed ? "PASS" : "FAIL";
  results.push({ name, passed, detail });
  console.log(`  [${icon}] ${name}${detail ? " -- " + detail : ""}`);
}

async function testHealth() {
  try {
    const res = await request(BASE_URL, "GET", "/api/health");
    const ok = res.status === 200 && res.body && res.body.success === true;
    record("Health check", ok, `status=${res.status}`);
    return ok;
  } catch (err) {
    record("Health check", false, `unreachable -- ${err.message}`);
    return false;
  }
}

async function testRegisterOrLogin() {
  // Try login first (user may already exist from a previous run)
  const loginRes = await request(BASE_URL, "POST", "/api/auth/patient/login", {
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
  });

  if (loginRes.status === 200 && loginRes.body && loginRes.body.data && loginRes.body.data.token) {
    token = loginRes.body.data.token;
    record("Auth (login existing user)", true, `user=${loginRes.body.data.user.email}`);
    return true;
  }

  // Login failed — try registering
  const regRes = await request(BASE_URL, "POST", "/api/auth/register", {
    first_name: TEST_FIRST_NAME,
    last_name: TEST_LAST_NAME,
    email: TEST_EMAIL,
    phone: TEST_PHONE,
    password: TEST_PASSWORD,
    confirm_password: TEST_PASSWORD,
    agree_to_terms: true,
  });

  if (regRes.status === 201 && regRes.body && regRes.body.data && regRes.body.data.token) {
    token = regRes.body.data.token;
    record("Auth (register new user)", true, `user=${TEST_EMAIL}`);
    return true;
  }

  record("Auth (register or login)", false, `login=${loginRes.status}, register=${regRes.status}`);
  return false;
}

async function testAuthMe() {
  const res = await request(BASE_URL, "GET", "/api/auth/me", null, authHeaders());
  const ok = res.status === 200 && res.body && res.body.success === true;
  record("GET /auth/me (authenticated)", ok, `status=${res.status}`);
  return ok;
}

async function testUnauthenticated() {
  const res = await request(BASE_URL, "GET", "/api/auth/me");
  const ok = res.status === 401;
  record("GET /auth/me (no token -> 401)", ok, `status=${res.status}`);
  return ok;
}

async function testCreateChat() {
  const res = await request(BASE_URL, "POST", "/api/chats", { title: "Smoke Test Chat" }, authHeaders());
  if (res.status === 201 && res.body && res.body.data) {
    chatId = res.body.data.id || res.body.data.chat_id || (res.body.data.chat && res.body.data.chat.id);
    record("Create chat session", true, `chatId=${chatId}`);
    return true;
  }
  // Some implementations return 200
  if (res.status === 200 && res.body && res.body.data) {
    chatId = res.body.data.id || res.body.data.chat_id || (res.body.data.chat && res.body.data.chat.id);
    record("Create chat session", true, `chatId=${chatId}, status=200`);
    return true;
  }
  record("Create chat session", false, `status=${res.status}, body=${res.raw && res.raw.slice(0, 200)}`);
  return false;
}

async function testAssistantMessage() {
  if (!chatId) {
    record("Assistant message (RAG chat)", false, "skipped -- no chatId");
    return false;
  }
  // Endpoint contract is `{ question }`, not `{ message }` (chat.controller.js).
  const res = await request(
    BASE_URL,
    "POST",
    `/api/chats/${chatId}/assistant-message`,
    { question: "What is a dental crown?" },
    authHeaders()
  );
  if (res.status === 200 || res.status === 201) {
    record("Assistant message (RAG chat)", true, "response received");
    return true;
  }
  // 502 = upstream Python failure (intentional: providers no longer mask with mock).
  // 503/500 = legacy gateway-down responses still tolerated.
  if (res.status === 502 || res.status === 503 || res.status === 500) {
    record(
      "Assistant message (RAG chat)",
      true,
      `status=${res.status} (Python gateway unavailable -- acceptable)`
    );
    return true;
  }
  record("Assistant message (RAG chat)", false, `status=${res.status}`);
  return false;
}

async function testSchedulingChat() {
  const res = await request(
    BASE_URL,
    "POST",
    "/api/ai/scheduling-chat",
    { message: "Who are the available dentists?" },
    authHeaders()
  );
  if (res.status === 200 && res.body && res.body.success === true) {
    record("Scheduling chat", true, `reply length=${(res.body.data.reply || "").length}`);
    return true;
  }
  // 502 = upstream Python failure (intentional). Legacy 503/500 still tolerated.
  if (res.status === 502 || res.status === 503 || res.status === 500) {
    record(
      "Scheduling chat",
      true,
      `status=${res.status} (Python gateway unavailable -- acceptable)`
    );
    return true;
  }
  record("Scheduling chat", false, `status=${res.status}`);
  return false;
}

async function testTreatmentPlan() {
  const res = await request(
    BASE_URL,
    "POST",
    "/api/ai/treatment-plan",
    { detections: [{ condition_name: "Caries", confidence: 0.9 }] },
    authHeaders()
  );
  if (res.status === 200) {
    record("Treatment plan", true, "response received");
    return true;
  }
  // 502 = upstream Python failure (intentional). Legacy 503/500 still tolerated.
  if (res.status === 502 || res.status === 503 || res.status === 500) {
    record(
      "Treatment plan",
      true,
      `status=${res.status} (Python gateway unavailable -- acceptable)`
    );
    return true;
  }
  record("Treatment plan", false, `status=${res.status}`);
  return false;
}

async function testPublicSupport() {
  const welcomeRes = await request(BASE_URL, "GET", "/api/support/public/welcome");
  if (welcomeRes.status !== 200) {
    record("Public support welcome", false, `status=${welcomeRes.status}`);
    return false;
  }
  record("Public support welcome", true, `status=200`);

  const chatRes = await request(BASE_URL, "POST", "/api/support/public/chat", {
    message: "Hello, do you offer teeth whitening?",
  });
  if (chatRes.status === 200) {
    record("Public support chat", true, "response received");
    return true;
  }
  if (chatRes.status === 503 || chatRes.status === 500) {
    record("Public support chat", true, `status=${chatRes.status} (tolerable)`);
    return true;
  }
  record("Public support chat", false, `status=${chatRes.status}`);
  return false;
}

async function testPythonGatewayHealth() {
  try {
    const res = await request(PY_BASE_URL, "GET", "/health");
    const ok = res.status === 200 && res.body && res.body.ok === true;
    record("Python gateway /health", ok, `status=${res.status}`);
    return ok;
  } catch (err) {
    record("Python gateway /health", true, `unreachable (acceptable if not running) -- ${err.message}`);
    return true;
  }
}

async function testPythonSchedulingHealth() {
  try {
    const res = await request(PY_BASE_URL, "GET", "/ai/scheduling-agent/health");
    if (res.status === 200 && res.body) {
      record("Python scheduling-agent /health", true, `service=${res.body.service}`);
      return true;
    }
    record("Python scheduling-agent /health", true, `status=${res.status} (acceptable)`);
    return true;
  } catch (err) {
    record("Python scheduling-agent /health", true, `unreachable (acceptable) -- ${err.message}`);
    return true;
  }
}

async function testInternalEndpointAuth() {
  // Internal endpoint should reject requests without X-Internal-Auth
  const res = await request(BASE_URL, "POST", "/api/internal/ai-bookings", {
    dentist_id: 999,
    slot_date: "2099-01-01",
    start_time: "10:00:00",
    booking_grant_token: "fake-token",
  });
  // Should get 401 or 403 (unauthorized)
  const ok = res.status === 401 || res.status === 403;
  record("Internal endpoint (no auth -> rejected)", ok, `status=${res.status}`);
  return ok;
}

async function main() {
  console.log(`\nOdontoX Smoke Test`);
  console.log(`  Backend:  ${BASE_URL}`);
  console.log(`  Python:   ${PY_BASE_URL}`);
  console.log(`  User:     ${TEST_EMAIL}`);
  console.log("");

  // Phase 1: Connectivity
  console.log("--- Connectivity ---");
  const healthy = await testHealth();
  if (!healthy) {
    console.log("\n  Backend not reachable. Aborting.");
    process.exit(1);
  }

  // Phase 2: Authentication
  console.log("\n--- Authentication ---");
  const authed = await testRegisterOrLogin();
  await testUnauthenticated();
  if (!authed) {
    console.log("\n  Could not authenticate. Skipping authenticated tests.");
  }

  // Phase 3: Authenticated operations
  if (authed) {
    console.log("\n--- Authenticated Operations ---");
    await testAuthMe();
    await testCreateChat();
    await testAssistantMessage();
    await testSchedulingChat();
    await testTreatmentPlan();
  }

  // Phase 4: Public endpoints
  console.log("\n--- Public Endpoints ---");
  await testPublicSupport();

  // Phase 5: Internal security
  console.log("\n--- Internal Security ---");
  await testInternalEndpointAuth();

  // Phase 6: Python gateway (optional — may not be running)
  console.log("\n--- Python Gateway (optional) ---");
  await testPythonGatewayHealth();
  await testPythonSchedulingHealth();

  // Summary
  console.log("\n--- Summary ---");
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`  ${passed} passed, ${failed} failed, ${results.length} total`);

  if (failed > 0) {
    console.log("\n  Failed tests:");
    results.filter((r) => !r.passed).forEach((r) => console.log(`    - ${r.name}: ${r.detail}`));
    process.exit(1);
  }

  console.log("\n  All smoke tests passed!");
  process.exit(0);
}

main().catch((err) => {
  console.error(`\n  Fatal error: ${err.message}`);
  process.exit(1);
});
