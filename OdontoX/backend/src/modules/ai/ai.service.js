const fs = require("fs");
const path = require("path");
const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const { getXrayById } = require("../xrays/xray.service");
const { createReport, getLatestReportForXray } = require("../reports/report.service");
const { runDentalDetection } = require("./providers/yolo.provider");

const ANALYSIS_DIR = path.resolve(process.cwd(), "uploads", "analyses");

// Confidence threshold + per-class palette + production-detection predicate
// all come from the shared module (which loads the JSON source of truth).
// No other file in the backend defines these values.
const {
  MIN_DETECTION_CONFIDENCE,
  DETECTION_PALETTE,
  detectionColor,
  isProductionDetection,
} = require("./detection-constants");

const ensureAnalysisDir = () => {
  fs.mkdirSync(ANALYSIS_DIR, { recursive: true });
};

const getMimeType = (imagePath) => {
  const extension = path.extname(imagePath).toLowerCase();

  if (extension === ".png") {
    return "image/png";
  }

  if (extension === ".jpg" || extension === ".jpeg") {
    return "image/jpeg";
  }

  return "application/octet-stream";
};

const getPngDimensions = (buffer) => {
  const signature = "89504e470d0a1a0a";

  if (buffer.subarray(0, 8).toString("hex") !== signature) {
    return null;
  }

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
};

// Build a polygon "points" attribute string from normalized [x,y] pairs.
// Hard gate: returns "" when the detection lacks a valid real-segmentation
// polygon. There is NO ellipse/rectangle fallback — by contract the caller
// only passes detections that `isProductionDetection` accepts.
const polygonPointsAttr = (detection, width, height) => {
  const pts = Array.isArray(detection.points) ? detection.points : [];
  if (pts.length < 3) return "";
  return pts
    .map(([nx, ny]) => `${(Number(nx) * width).toFixed(2)},${(Number(ny) * height).toFixed(2)}`)
    .join(" ");
};

// Render the analysis snapshot used by the chat thumbnail and as a generic
// archive artifact. Uses segmentation polygons exclusively — no bounding
// rectangles. Opacity 0.35 with a soft stroke + drop-shadow for definition.
const createAnnotatedSvg = ({ imagePath, detections }) => {
  ensureAnalysisDir();
  const imageBuffer = fs.readFileSync(imagePath);
  const dimensions = getPngDimensions(imageBuffer) || { width: 1200, height: 800 };
  const mimeType = getMimeType(imagePath);
  const dataUri = `data:${mimeType};base64,${imageBuffer.toString("base64")}`;
  const width = dimensions.width;
  const height = dimensions.height;

  const overlays = detections
    .map((detection, index) => {
      const pointsAttr = polygonPointsAttr(detection, width, height);
      // Defensive skip: by contract we only receive gated detections, but
      // refuse to emit a rectangle-shaped placeholder either way.
      if (!pointsAttr) return "";
      const color = detectionColor(detection.condition_name);
      const labelXn = Number(detection.x) || 0;
      const labelYn = Number(detection.y) || 0;
      const labelX = Math.max(8, labelXn * width);
      const labelY = Math.max(28, labelYn * height - 8);
      const confidence = Math.round(Number(detection.confidence) * 100);
      const labelText = `${detection.condition_name} (${confidence}%)`;
      const labelW = Math.max(180, labelText.length * 10 + 40);

      return `
        <polygon
          points="${pointsAttr}"
          fill="${color}"
          fill-opacity="0.35"
          stroke="${color}"
          stroke-width="3"
          stroke-linejoin="round"
          filter="url(#mask-glow-${index})"
        />
        <defs>
          <filter id="mask-glow-${index}" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect x="${labelX}" y="${labelY - 18}" width="${labelW}" height="22" fill="${color}" opacity="0.9" rx="6" />
        <text x="${labelX + 8}" y="${labelY - 3}" fill="#0b0b0b" font-size="14" font-family="Arial, sans-serif" font-weight="700">${labelText}</text>
      `;
    })
    .join("\n");

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <image href="${dataUri}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" />
      ${overlays}
    </svg>
  `.trim();

  const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}.svg`;
  const absolutePath = path.join(ANALYSIS_DIR, fileName);
  const relativePath = path.join("uploads", "analyses", fileName);
  fs.writeFileSync(absolutePath, svg, "utf8");

  return relativePath;
};

const runMockYolo = async (imagePath) => runDentalDetection({ imagePath });

const buildAnalysisSummary = (detections) => {
  if (!detections || detections.length === 0) {
    return "The model did not flag a specific finding in this image, but the result still requires dentist review.";
  }

  const uniqueLabels = [...new Set(detections.map((item) => item.condition_name))];
  return `The model flagged ${detections.length} potential finding(s), including ${uniqueLabels.join(
    ", "
  )}. These results are supportive and should be confirmed by a dentist.`;
};

const buildReportPayload = ({
  xray,
  aiRunId,
  modelVersion,
  detections,
  summary,
  annotatedImagePath,
}) => ({
  version: 1,
  type: "analysis_report",
  title: "OdontoX AI Analysis Report",
  generated_at: new Date().toISOString(),
  summary,
  model_version: modelVersion,
  ai_run_id: aiRunId,
  xray_id: xray.id,
  original_filename: xray.original_filename,
  findings: detections.map((detection) => ({
    condition_name: detection.condition_name,
    confidence: detection.confidence,
    x: detection.x,
    y: detection.y,
    w: detection.w,
    h: detection.h,
    // Segmentation polygon (normalized [x,y] pairs in image space). Used by
    // the viewer modal and the PDF to render masks instead of rectangles.
    points: Array.isArray(detection.points) ? detection.points : [],
    mask_source: detection.mask_source || "unknown",
    detected_at: new Date().toISOString(),
  })),
  disclaimer:
    "AI-generated findings are supportive insights and must be reviewed by a qualified dental professional.",
  artifacts: {
    annotated_image_path: annotatedImagePath,
  },
});

const persistAiRun = async ({ xrayId, aiResult }) => {
  const [aiRunResult] = await sequelize.query(
    `
    INSERT INTO ai_runs (
      xray_id,
      model_version,
      created_at
    )
    VALUES (
      :xrayId,
      :modelVersion,
      NOW()
    )
    `,
    {
      replacements: {
        xrayId,
        modelVersion: aiResult.model_version,
      },
    }
  );

  const aiRunId =
    typeof aiRunResult === "number" ? aiRunResult : aiRunResult?.insertId;

  if (!aiRunId) {
    throw new ApiError(500, "AI run created but id was not returned");
  }

  for (const detection of aiResult.detections) {
    await sequelize.query(
      `
      INSERT INTO detections (
        run_id,
        condition_name,
        confidence
      )
      VALUES (
        :runId,
        :conditionName,
        :confidence
      )
      `,
      {
        replacements: {
          runId: aiRunId,
          conditionName: detection.condition_name,
          confidence: detection.confidence,
        },
      }
    );
  }

  return aiRunId;
};

const runAnalysisPipeline = async ({ xray, generatedBy }) => {
  const aiResult = await runMockYolo(xray.storage_path);

  // Gate #2 (backend): strict production predicate.
  //   - confidence >= MIN_DETECTION_CONFIDENCE
  //   - mask_source ∈ ALLOWED_MASK_SOURCES (real segmentation only)
  //   - polygon has >= MIN_POLYGON_VERTICES valid [x,y] pairs
  // Nothing downstream (DB, chat payload, SVG, PDF, chat-stream) ever sees
  // a detection that fails this predicate.
  const rawDetections = Array.isArray(aiResult.detections) ? aiResult.detections : [];
  const filteredDetections = rawDetections.filter(isProductionDetection);
  const droppedCount = rawDetections.length - filteredDetections.length;
  if (droppedCount > 0) {
    console.info(
      `[AI] Dropped ${droppedCount} detection(s) that failed the production gate (conf/mask_source/points)`
    );
  }

  // Final-gate assertion: if anything non-production sneaks past, fail
  // loudly rather than writing it to the DB.
  for (const d of filteredDetections) {
    if (!isProductionDetection(d)) {
      throw new ApiError(
        500,
        "AI pipeline integrity error: non-production detection reached persistence gate"
      );
    }
  }
  const filteredResult = { ...aiResult, detections: filteredDetections };

  const summary = aiResult.summary || buildAnalysisSummary(filteredDetections);
  const annotatedImagePath = createAnnotatedSvg({
    imagePath: path.resolve(process.cwd(), xray.storage_path),
    detections: filteredDetections,
  });
  const aiRunId = await persistAiRun({
    xrayId: xray.id,
    aiResult: filteredResult,
  });

  const reportPayload = buildReportPayload({
    xray,
    aiRunId,
    modelVersion: aiResult.model_version,
    detections: filteredDetections,
    summary,
    annotatedImagePath,
  });

  const report = await createReport({
    xrayId: xray.id,
    generatedBy,
    payload: reportPayload,
  });

  return {
    xray_id: xray.id,
    ai_run_id: aiRunId,
    detections: filteredDetections,
    summary,
    report,
    annotated_image_path: annotatedImagePath,
  };
};

const getAiRunById = async ({ runId, userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      ar.id,
      ar.xray_id,
      ar.model_version,
      ar.created_at
    FROM ai_runs ar
    JOIN xrays x ON x.id = ar.xray_id
    WHERE ar.id = :runId AND x.patient_id = :userId
    LIMIT 1
    `,
    {
      replacements: { runId, userId },
    }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "AI run not found or access denied");
  }

  return rows[0];
};

const getAiRunDetections = async ({ runId, userId }) => {
  await getAiRunById({ runId, userId });

  const [rows] = await sequelize.query(
    `
    SELECT
      id,
      run_id,
      condition_name,
      confidence
    FROM detections
    WHERE run_id = :runId
    ORDER BY confidence DESC
    `,
    {
      replacements: { runId },
    }
  );

  return rows;
};

// Like getAiRunDetections, but returns the richer detection shape produced by
// the analyze-xray pipeline — including normalized bbox `x, y, w, h`,
// segmentation `points`, and `mask_source`. The `detections` table only
// stores `condition_name + confidence`, so we recover the bbox information
// from the matching report payload (which `runAnalysisPipeline` writes from
// `buildReportPayload.findings`).
//
// Used by the AI treatment-plan endpoint: the Python gateway computes per-
// detection severity from `area * confidence`, which requires bbox info.
// When no matching report is found we degrade to the SQL detections so the
// caller still gets condition_name + confidence and the Python side falls
// back to confidence-only severity (still produces a valid clinical report).
const getAiRunFindings = async ({ runId, userId }) => {
  const run = await getAiRunById({ runId, userId });

  // The link between a run and its full findings is the `ai_run_id` field
  // embedded inside `reports.report_text` (a JSON blob). Multiple reports
  // can exist for the same xray (re-runs), so we scan from newest first
  // and pick the one whose payload references this exact runId.
  const [reportRows] = await sequelize.query(
    `
    SELECT id, report_text
    FROM reports
    WHERE xray_id = :xrayId
    ORDER BY id DESC
    `,
    {
      replacements: { xrayId: run.xray_id },
    }
  );

  for (const row of reportRows) {
    let payload = null;
    try {
      payload = JSON.parse(row.report_text);
    } catch (_err) {
      continue;
    }
    if (!payload || Number(payload.ai_run_id) !== Number(runId)) continue;
    if (!Array.isArray(payload.findings)) continue;
    return payload.findings;
  }

  // Fallback: no matching report (older run, manual import, etc.). Return
  // the SQL detections so the Python treatment-plan endpoint still has the
  // minimum it needs (condition_name + confidence).
  return getAiRunDetections({ runId, userId });
};

const analyzeXrayById = async ({ xrayId, userId }) => {
  const xray = await getXrayById({ xrayId, userId });
  return runAnalysisPipeline({
    xray,
    generatedBy: userId,
  });
};

const getLatestResultForXray = async ({ xrayId, userId }) => {
  await getXrayById({ xrayId, userId });

  const [runs] = await sequelize.query(
    `
    SELECT
      ar.id,
      ar.xray_id,
      ar.model_version,
      ar.created_at
    FROM ai_runs ar
    WHERE ar.xray_id = :xrayId
    ORDER BY ar.created_at DESC, ar.id DESC
    LIMIT 1
    `,
    {
      replacements: { xrayId },
    }
  );

  if (runs.length === 0) {
    throw new ApiError(404, "No AI results found for this X-ray");
  }

  const run = runs[0];
  const detections = await getAiRunDetections({
    runId: run.id,
    userId,
  });
  const report = await getLatestReportForXray({
    xrayId,
    userId,
  });

  return {
    ...run,
    detections,
    report,
  };
};

module.exports = {
  runMockYolo,
  runAnalysisPipeline,
  getAiRunById,
  getAiRunDetections,
  getAiRunFindings,
  analyzeXrayById,
  getLatestResultForXray,
  createAnnotatedSvg,
  buildAnalysisSummary,
  MIN_DETECTION_CONFIDENCE,
  detectionColor,
  DETECTION_PALETTE,
};
