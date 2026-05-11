const { analyzeXrayViaPython, analyzeXrayViaPythonMultipart } = require("../../../integration/python-ai.client");
const { normalizeXrayResult } = require("../../../integration/xray-result.mapper");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");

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

const runDentalDetection = async ({ imagePath }) => {
  if (!usePythonAiService()) {
    return getMockDetection({ imagePath });
  }

  try {
    const analyzeFn = useMultipart() ? analyzeXrayViaPythonMultipart : analyzeXrayViaPython;
    const raw = await analyzeFn({ imagePath });
    return normalizeXrayResult(raw);
  } catch (error) {
    console.warn("[AI] Python service failed, using mock fallback:", error.message);
    return getMockDetection({ imagePath });
  }
};

module.exports = {
  runDentalDetection,
};
