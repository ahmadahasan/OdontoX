const fs = require("fs");
const path = require("path");
const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const { getXrayById } = require("../xrays/xray.service");
const { createReport, getLatestReportForXray } = require("../reports/report.service");
const { runDentalDetection } = require("./providers/yolo.provider");

const ANALYSIS_DIR = path.resolve(process.cwd(), "uploads", "analyses");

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
      const x = detection.x * width;
      const y = detection.y * height;
      const w = detection.w * width;
      const h = detection.h * height;
      const labelY = Math.max(24, y - 8);
      const confidence = Math.round(Number(detection.confidence) * 100);
      const palette = ["#59c3c3", "#f45b69", "#ffd166", "#6c63ff"];
      const color = palette[index % palette.length];

      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${color}" stroke-width="4" rx="8" />
        <rect x="${x}" y="${labelY - 18}" width="${Math.max(
          180,
          detection.condition_name.length * 10 + 70
        )}" height="24" fill="${color}" opacity="0.85" rx="6" />
        <text x="${x + 10}" y="${labelY - 2}" fill="#0b0b0b" font-size="14" font-family="Arial, sans-serif" font-weight="700">
          ${detection.condition_name} (${confidence}%)
        </text>
      `;
    })
    .join("\n");

  const footer = `
    <rect x="24" y="${height - 88}" width="${Math.min(540, width - 48)}" height="56" fill="#111111" opacity="0.7" rx="14" />
    <text x="44" y="${height - 56}" fill="#ffffff" font-size="18" font-family="Arial, sans-serif" font-weight="700">
      OdontoX AI-assisted detection overlay
    </text>
  `;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <image href="${dataUri}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" />
      <rect x="0" y="0" width="${width}" height="${height}" fill="#000000" opacity="0.08" />
      ${overlays}
      ${footer}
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
  const summary = aiResult.summary || buildAnalysisSummary(aiResult.detections);
  const annotatedImagePath = createAnnotatedSvg({
    imagePath: path.resolve(process.cwd(), xray.storage_path),
    detections: aiResult.detections,
  });
  const aiRunId = await persistAiRun({
    xrayId: xray.id,
    aiResult,
  });

  const reportPayload = buildReportPayload({
    xray,
    aiRunId,
    modelVersion: aiResult.model_version,
    detections: aiResult.detections,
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
    detections: aiResult.detections,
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
  analyzeXrayById,
  getLatestResultForXray,
};
