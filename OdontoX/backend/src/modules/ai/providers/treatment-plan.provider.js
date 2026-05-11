const { treatmentPlanViaPython } = require("../../../integration/python-ai.client");
const { generateMockTreatmentPlan } = require("./treatment-plan.mock");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");

const usePythonTreatmentPlanService = () => pyAi.use.treatmentPlan;

// Phase 3A — renamed from `getTreatmentPlan` to `getAiTreatmentPlanSuggestion`
// (per IMPLEMENTATION_SAFETY_REPORT.md §10 item #3) to disambiguate from the
// unrelated same-named function in `modules/treatment-plans/` which operates
// on dentist-authored plans persisted in MySQL `treatment_plans`.
const getAiTreatmentPlanSuggestion = async ({ detections, patientAge = null }) => {
  if (!usePythonTreatmentPlanService()) {
    return generateMockTreatmentPlan({ detections, patientAge });
  }

  try {
    const result = await treatmentPlanViaPython({
      detections,
      patientAge,
    });
    return result;
  } catch (error) {
    console.warn("[Treatment Plan] Python service failed, using mock fallback:", error.message);
    return generateMockTreatmentPlan({ detections, patientAge });
  }
};

module.exports = {
  getAiTreatmentPlanSuggestion,
};
