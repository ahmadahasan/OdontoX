// Phase 2 — central read-only configuration object.
// All Python AI gateway settings (base URL, timeout, retries, feature flags)
// must be read from this module instead of `process.env.*` directly.
// This ensures consistency, testability, and a single point to mock in tests.

require("dotenv").config();

// Match the existing semantics used across providers:
//   String(value || "").toLowerCase() === "true"
const isTrue = (v) => String(v || "").toLowerCase() === "true";

const pyAi = {
  baseUrl: (process.env.PY_AI_BASE_URL || "http://127.0.0.1:8001").replace(/\/$/, ""),
  timeoutMs: Number(process.env.PY_AI_TIMEOUT_MS || 15000),
  retries: Number(process.env.PY_AI_RETRIES || 2),
  internalAuthToken: (process.env.INTERNAL_AUTH_TOKEN || "").trim(),
  use: {
    yolo: isTrue(process.env.USE_PY_AI_SERVICE),
    rag: isTrue(process.env.USE_PY_AI_RAG_SERVICE),
    scheduling: isTrue(process.env.USE_PY_AI_SCHEDULING_SERVICE),
    treatmentPlan: isTrue(process.env.USE_PY_AI_TREATMENT_PLAN_SERVICE),
    multipart: isTrue(process.env.PY_AI_USE_MULTIPART),
    streamRag: isTrue(process.env.STREAM_RAG),
  },
};

module.exports = { pyAi };
