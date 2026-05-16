const fs = require("fs");
const path = require("path");
const { analyzeXrayViaPython, analyzeXrayViaPythonMultipart } = require("../../../integration/python-ai.client");
const { normalizeXrayResult } = require("../../../integration/xray-result.mapper");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");
const ApiError = require("../../../utils/ApiError");

const usePythonAiService = () => pyAi.use.yolo;
const useMultipart = () => pyAi.use.multipart;

const getMockDetection = ({ imagePath }) => ({
  model_version: "yolov8-dental-v1",
  detections: [
    {
      condition_name: "Caries",
      confidence: 0.91,
      x: 0.42,
      y: 0.38,
      w: 0.08,
      h: 0.06,
    },
  ],
  summary: `I detected 1 possible caries lesion with high confidence in ${imagePath}.`,
});

// Single source of truth for the image path contract. multer writes to
// `uploads/xrays/<file>` relative to process.cwd(), and `xray.storage_path`
// stores that relative path. The Python gateway resolves relative paths
// against its OWN project root, which is the wrong base when both services
// don't share an identical working directory. Resolve to absolute here so
// Python's _resolve_image_path short-circuits via candidate.is_absolute().
const resolveAndVerifyImagePath = (imagePath) => {
  if (!imagePath || typeof imagePath !== "string") {
    throw new ApiError(400, "X-ray image path is required");
  }
  const absolutePath = path.isAbsolute(imagePath)
    ? imagePath
    : path.resolve(process.cwd(), imagePath);
  if (!fs.existsSync(absolutePath)) {
    console.error(
      `[AI] X-ray file missing on backend storage. input="${imagePath}" resolved="${absolutePath}" cwd="${process.cwd()}"`
    );
    throw new ApiError(
      404,
      `X-ray file not found on backend storage: ${absolutePath}`
    );
  }
  return absolutePath;
};

const runDentalDetection = async ({ imagePath }) => {
  if (!usePythonAiService()) {
    // Feature flag intentionally off: dev/local mode using mock by design.
    return getMockDetection({ imagePath });
  }

  // Fail-fast file check + resolve to absolute BEFORE crossing the wire.
  const absolutePath = resolveAndVerifyImagePath(imagePath);
  console.info(
    `[AI] Sending X-ray to Python gateway: path="${absolutePath}" multipart=${useMultipart()}`
  );

  try {
    const analyzeFn = useMultipart() ? analyzeXrayViaPythonMultipart : analyzeXrayViaPython;
    const raw = await analyzeFn({ imagePath: absolutePath });
    return normalizeXrayResult(raw);
  } catch (error) {
    console.error(
      `[AI] Python YOLO service failed for path="${absolutePath}": ${error && error.message}`,
      error && error.stack ? error.stack : ""
    );
    if (pyAi.allowMockAiFallback) {
      console.warn(
        "[AI] ALLOW_MOCK_AI_FALLBACK=true → returning mock detection"
      );
      return getMockDetection({ imagePath: absolutePath });
    }
    // Preserve upstream ApiError statuses (e.g. 502 from python-ai.client)
    // and translate everything else into a 502 gateway failure.
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      502,
      `X-ray analysis service unavailable: ${error && error.message ? error.message : "upstream error"}`
    );
  }
};

module.exports = {
  runDentalDetection,
};
