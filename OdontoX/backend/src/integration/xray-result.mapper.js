const normalizePoints = (raw) => {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push([x, y]);
  }
  return out;
};

const normalizeDetection = (item = {}) => ({
  condition_name: String(item.condition_name || item.condition || "Unknown"),
  confidence: Number(item.confidence || 0),
  x: Number(item.x || 0),
  y: Number(item.y || 0),
  w: Number(item.w || 0),
  h: Number(item.h || 0),
  points: normalizePoints(item.points),
  mask_source: item.mask_source ? String(item.mask_source) : "unknown",
});

const normalizeXrayResult = (raw = {}) => {
  const detections = Array.isArray(raw.detections) ? raw.detections.map(normalizeDetection) : [];

  return {
    model_version: String(raw.model_version || "python-ai-unknown"),
    summary:
      raw.summary ||
      (detections.length > 0
        ? `Detected ${detections.length} finding(s) from Python AI service.`
        : "No findings returned by Python AI service."),
    detections,
  };
};

module.exports = {
  normalizeXrayResult,
};

