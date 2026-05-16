// SINGLE SOURCE OF TRUTH (backend side) for AI detection visualisation +
// filtering. Values are loaded from OdontoX/shared/detection-constants.json
// at require-time. The frontend (detection-constants.ts) and the Python
// gateway (detection_constants.py) load THE SAME JSON file, so there is
// exactly one definition of the threshold + palette across the system.
//
// HARD RULE: no other file may define MIN_DETECTION_CONFIDENCE, the palette,
// or the allowed mask sources. Consumers must require this module.

const path = require("path");
const fs = require("fs");

const SHARED_JSON_PATH = path.resolve(
  __dirname,
  "..",
  "..",
  "..",
  "..",
  "shared",
  "detection-constants.json"
);

let loaded;
try {
  loaded = JSON.parse(fs.readFileSync(SHARED_JSON_PATH, "utf8"));
} catch (err) {
  throw new Error(
    `[detection-constants] Failed to load ${SHARED_JSON_PATH}: ${err.message}. ` +
      "This file is the single source of truth for MIN_DETECTION_CONFIDENCE " +
      "and must be present."
  );
}

const MIN_DETECTION_CONFIDENCE = Number(loaded.MIN_DETECTION_CONFIDENCE);
if (!Number.isFinite(MIN_DETECTION_CONFIDENCE) || MIN_DETECTION_CONFIDENCE < 0) {
  throw new Error(
    `[detection-constants] MIN_DETECTION_CONFIDENCE must be a non-negative number (got ${loaded.MIN_DETECTION_CONFIDENCE})`
  );
}

const DETECTION_PALETTE = Array.isArray(loaded.DETECTION_PALETTE)
  ? loaded.DETECTION_PALETTE.map(String)
  : [];
if (DETECTION_PALETTE.length === 0) {
  throw new Error("[detection-constants] DETECTION_PALETTE must be a non-empty array");
}

const ALLOWED_MASK_SOURCES = Array.isArray(loaded.ALLOWED_MASK_SOURCES)
  ? new Set(loaded.ALLOWED_MASK_SOURCES.map(String))
  : new Set();
if (ALLOWED_MASK_SOURCES.size === 0) {
  throw new Error("[detection-constants] ALLOWED_MASK_SOURCES must be a non-empty array");
}

const MIN_POLYGON_VERTICES = Number(loaded.MIN_POLYGON_VERTICES);
if (!Number.isInteger(MIN_POLYGON_VERTICES) || MIN_POLYGON_VERTICES < 3) {
  throw new Error(
    `[detection-constants] MIN_POLYGON_VERTICES must be an integer >= 3 (got ${loaded.MIN_POLYGON_VERTICES})`
  );
}

// Deterministic className → color mapping. The same class always produces
// the same palette index (stable hash, NO random). Mirrored byte-for-byte
// on the frontend and in the PDF generator.
const detectionColor = (className) => {
  const name = String(className || "");
  let h = 0;
  for (let i = 0; i < name.length; i += 1) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return DETECTION_PALETTE[Math.abs(h) % DETECTION_PALETTE.length];
};

// Predicate used by final-gate validators.
const isProductionDetection = (d) => {
  if (!d || typeof d !== "object") return false;
  if (!ALLOWED_MASK_SOURCES.has(String(d.mask_source || ""))) return false;
  if (Number(d.confidence) < MIN_DETECTION_CONFIDENCE) return false;
  const pts = Array.isArray(d.points) ? d.points : [];
  if (pts.length < MIN_POLYGON_VERTICES) return false;
  for (const p of pts) {
    if (!Array.isArray(p) || p.length < 2) return false;
    if (!Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1]))) return false;
  }
  return true;
};

module.exports = {
  MIN_DETECTION_CONFIDENCE,
  DETECTION_PALETTE,
  ALLOWED_MASK_SOURCES,
  MIN_POLYGON_VERTICES,
  detectionColor,
  isProductionDetection,
};
