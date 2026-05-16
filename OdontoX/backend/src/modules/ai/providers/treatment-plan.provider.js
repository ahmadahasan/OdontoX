const { treatmentPlanViaPython } = require("../../../integration/python-ai.client");
const { generateMockTreatmentPlan } = require("./treatment-plan.mock");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");
const ApiError = require("../../../utils/ApiError");

const usePythonTreatmentPlanService = () => pyAi.use.treatmentPlan;

// Phase 3A — renamed from `getTreatmentPlan` to `getAiTreatmentPlanSuggestion`
// (per IMPLEMENTATION_SAFETY_REPORT.md §10 item #3) to disambiguate from the
// unrelated same-named function in `modules/treatment-plans/` which operates
// on dentist-authored plans persisted in MySQL `treatment_plans`.
const getAiTreatmentPlanSuggestion = async ({ detections, patientAge = null }) => {
  if (!usePythonTreatmentPlanService()) {
    // Feature flag intentionally off: dev/local mode using mock by design.
    return generateMockTreatmentPlan({ detections, patientAge });
  }

  try {
    const result = await treatmentPlanViaPython({
      detections,
      patientAge,
    });
    return result;
  } catch (error) {
    console.error(
      `[Treatment Plan] Python service failed: ${error && error.message}`,
      error && error.stack ? error.stack : ""
    );
    if (pyAi.allowMockAiFallback) {
      console.warn(
        "[Treatment Plan] ALLOW_MOCK_AI_FALLBACK=true → returning mock treatment plan"
      );
      return generateMockTreatmentPlan({ detections, patientAge });
    }
    throw new ApiError(
      502,
      `Treatment plan service unavailable: ${error && error.message ? error.message : "upstream error"}`
    );
  }
};

module.exports = {
  getAiTreatmentPlanSuggestion,
};
