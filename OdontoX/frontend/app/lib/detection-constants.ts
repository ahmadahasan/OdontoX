// SINGLE SOURCE OF TRUTH (frontend side). Imports the same JSON file that
// backend/src/modules/ai/detection-constants.js and python_ai_gateway/
// detection_constants.py load. No other frontend file may redefine
// MIN_DETECTION_CONFIDENCE, the palette, or the mask-source allowlist.
//
// Vite inlines the JSON at build time; TypeScript is configured with
// `resolveJsonModule: true` so this import is fully type-checked.
import sharedConstants from "../../../shared/detection-constants.json";

export const MIN_DETECTION_CONFIDENCE: number = Number(
  (sharedConstants as { MIN_DETECTION_CONFIDENCE: number }).MIN_DETECTION_CONFIDENCE
);

export const DETECTION_PALETTE: ReadonlyArray<string> = Object.freeze(
  ((sharedConstants as { DETECTION_PALETTE: string[] }).DETECTION_PALETTE || []).map(
    String
  )
);

export const ALLOWED_MASK_SOURCES: ReadonlySet<string> = new Set(
  ((sharedConstants as { ALLOWED_MASK_SOURCES: string[] }).ALLOWED_MASK_SOURCES || []).map(
    String
  )
);

export const MIN_POLYGON_VERTICES: number = Number(
  (sharedConstants as { MIN_POLYGON_VERTICES: number }).MIN_POLYGON_VERTICES
);

// Hard-fail fast on malformed shared config. A misconfigured JSON must
// NOT silently default to unsafe values.
if (!Number.isFinite(MIN_DETECTION_CONFIDENCE) || MIN_DETECTION_CONFIDENCE < 0) {
  throw new Error(
    "[detection-constants] MIN_DETECTION_CONFIDENCE must be a non-negative number"
  );
}
if (DETECTION_PALETTE.length === 0) {
  throw new Error("[detection-constants] DETECTION_PALETTE must be non-empty");
}
if (ALLOWED_MASK_SOURCES.size === 0) {
  throw new Error("[detection-constants] ALLOWED_MASK_SOURCES must be non-empty");
}
if (!Number.isInteger(MIN_POLYGON_VERTICES) || MIN_POLYGON_VERTICES < 3) {
  throw new Error("[detection-constants] MIN_POLYGON_VERTICES must be an integer >= 3");
}

/** Deterministic className → color. Stable hash (NO random). Mirrors the
 *  backend implementation so the same class always gets the same color
 *  across viewer, thumbnail, and PDF. */
export function detectionColor(className: string): string {
  let h = 0;
  for (let i = 0; i < className.length; i += 1) {
    h = (h * 31 + className.charCodeAt(i)) | 0;
  }
  return DETECTION_PALETTE[Math.abs(h) % DETECTION_PALETTE.length];
}

export type RenderableDetection = {
  condition_name: string;
  confidence: number;
  points?: Array<[number, number] | number[]>;
  mask_source?: string;
};

/** Production-grade predicate used by the viewer + MessageCard. A
 *  detection must: (a) be a real segmentation polygon, (b) have
 *  >=MIN_POLYGON_VERTICES finite [x,y] pairs, (c) clear the confidence
 *  threshold. Anything else is dropped with no fallback shape. */
export function isProductionDetection(d: unknown): d is RenderableDetection {
  if (!d || typeof d !== "object") return false;
  const obj = d as Partial<RenderableDetection>;
  if (!ALLOWED_MASK_SOURCES.has(String(obj.mask_source || ""))) return false;
  if (!Number.isFinite(Number(obj.confidence))) return false;
  if (Number(obj.confidence) < MIN_DETECTION_CONFIDENCE) return false;
  const pts = Array.isArray(obj.points) ? obj.points : [];
  if (pts.length < MIN_POLYGON_VERTICES) return false;
  for (const p of pts) {
    if (!Array.isArray(p) || p.length < 2) return false;
    if (!Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1]))) return false;
  }
  return true;
}
