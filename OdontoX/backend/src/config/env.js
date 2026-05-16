// Phase 2 — central read-only configuration object.
// All Python AI gateway settings (base URL, timeout, retries, feature flags)
// must be read from this module instead of `process.env.*` directly.
// This ensures consistency, testability, and a single point to mock in tests.

require("dotenv").config();

// Match the existing semantics used across providers:
//   String(value || "").toLowerCase() === "true"
const isTrue = (v) => String(v || "").toLowerCase() === "true";

const WEAK_SECRETS = new Set(["", "change-me", "secret", "changeme"]);

const pyAi = {
  baseUrl: (process.env.PY_AI_BASE_URL || "http://127.0.0.1:8001").replace(/\/$/, ""),
  timeoutMs: Number(process.env.PY_AI_TIMEOUT_MS || 15000),
  retries: Number(process.env.PY_AI_RETRIES || 2),
  internalAuthToken: (process.env.INTERNAL_AUTH_TOKEN || "").trim(),
  // When true, providers fall back to mock data if the Python service fails.
  // Defaults to false so production never returns fabricated content silently.
  allowMockAiFallback: isTrue(process.env.ALLOW_MOCK_AI_FALLBACK),
  use: {
    yolo: isTrue(process.env.USE_PY_AI_SERVICE),
    rag: isTrue(process.env.USE_PY_AI_RAG_SERVICE),
    scheduling: isTrue(process.env.USE_PY_AI_SCHEDULING_SERVICE),
    treatmentPlan: isTrue(process.env.USE_PY_AI_TREATMENT_PLAN_SERVICE),
    multipart: isTrue(process.env.PY_AI_USE_MULTIPART),
    streamRag: isTrue(process.env.STREAM_RAG),
  },
};

// ── Startup validation ────────────────────────────────────────────────
// Fails fast in production when required env is missing or misconfigured.
// In development, downgrades to warnings so local setup is forgiving.
const validateEnv = () => {
  const errors = [];
  const warnings = [];
  const env = (process.env.NODE_ENV || "development").toLowerCase();
  const isProd = env === "production";

  const jwtSecret = (process.env.JWT_SECRET || "").trim();
  if (!jwtSecret || WEAK_SECRETS.has(jwtSecret.toLowerCase())) {
    errors.push("JWT_SECRET is missing or set to a weak default");
  }

  try {
    // eslint-disable-next-line no-new
    new URL(pyAi.baseUrl);
  } catch (_) {
    errors.push(`PY_AI_BASE_URL is not a valid URL: "${pyAi.baseUrl}"`);
  }

  // If any Python integration flag is on, the internal auth token must be set
  // so backend → Python requests carry X-Internal-Auth.
  const anyPyEnabled =
    pyAi.use.yolo || pyAi.use.rag || pyAi.use.scheduling || pyAi.use.treatmentPlan;
  if (anyPyEnabled && !pyAi.internalAuthToken) {
    errors.push(
      "INTERNAL_AUTH_TOKEN must be set when any USE_PY_AI_* flag is true"
    );
  }

  // Stream RAG only makes sense when the RAG service itself is enabled.
  if (pyAi.use.streamRag && !pyAi.use.rag) {
    errors.push(
      "STREAM_RAG=true requires USE_PY_AI_RAG_SERVICE=true (cannot stream a disabled service)"
    );
  }

  // Multipart upload only makes sense when YOLO is enabled.
  if (pyAi.use.multipart && !pyAi.use.yolo) {
    warnings.push(
      "PY_AI_USE_MULTIPART=true but USE_PY_AI_SERVICE=false (multipart flag is ignored)"
    );
  }

  // Mock fallback in production should be deliberate. Warn loudly.
  if (isProd && pyAi.allowMockAiFallback) {
    warnings.push(
      "ALLOW_MOCK_AI_FALLBACK=true in production: AI failures will silently return mock content"
    );
  }

  if (warnings.length) {
    for (const w of warnings) console.warn(`[env] WARN: ${w}`);
  }

  if (errors.length) {
    const message = `Environment misconfiguration:\n  - ${errors.join("\n  - ")}`;
    if (isProd) {
      // Fail fast — caller will exit.
      throw new Error(message);
    }
    console.error(`[env] ${message}`);
    console.error(
      "[env] Continuing in development. Set the above before running in production."
    );
  }
};

validateEnv();

module.exports = { pyAi, validateEnv };
