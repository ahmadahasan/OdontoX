// Mock used when USE_PY_AI_TREATMENT_PLAN_SERVICE=false (dev/local) or when
// ALLOW_MOCK_AI_FALLBACK=true and the Python gateway is unreachable.
//
// Shape MUST mirror the live Python /ai/treatment-plan response — including
// the rich roadmap fields produced by the multi-session planner in
// `python_ai_gateway/app.py`:
//   - estimated_sessions
//   - treatment_phases
//   - session_plan[]
//   - estimated_duration
//   - priority_order
//   - follow_up_requirements
//   - clinical_reasoning
//
// Keep this in lockstep with python_ai_gateway/app.py treatment_plan() so
// frontend consumers see a consistent envelope in both modes.
const generateMockTreatmentPlan = ({ detections, patientAge }) => {
  const condition = detections?.[0]?.condition_name || "normal";
  const today = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];
  return {
    status: "success",
    ai_report: {
      detected_issue: condition,
      procedures: ["Mock session 1", "Mock session 2"],
      medications: [],
    },
    clinical_report: {
      patient_age: patientAge ?? null,
      overall_risk: 0.0,
      patient_status: "Low Risk",
      findings: [],
    },
    daily_schedule: [
      { date: today, tasks: ["Session 1: Mock session 1"] },
      { date: tomorrow, tasks: ["Session 2: Mock session 2"] },
    ],
    estimated_sessions: 2,
    treatment_phases: ["Maintenance"],
    session_plan: [
      {
        session_number: 1,
        phase: "Maintenance",
        target_condition: condition,
        target_severity: "n/a",
        target_count: detections?.length || 0,
        title: "Mock session 1",
        steps: ["Mock step A", "Mock step B"],
        estimated_minutes: 30,
        suggested_date: today,
        reasoning: "Mock plan — Python gateway is disabled or unavailable.",
      },
      {
        session_number: 2,
        phase: "Maintenance",
        target_condition: condition,
        target_severity: "n/a",
        target_count: detections?.length || 0,
        title: "Mock session 2",
        steps: ["Mock step C"],
        estimated_minutes: 30,
        suggested_date: tomorrow,
        reasoning: "Mock plan — Python gateway is disabled or unavailable.",
      },
    ],
    estimated_duration: "1 day (single visit)",
    priority_order: condition === "normal" ? [] : [`${condition} (n/a)`],
    follow_up_requirements: ["6-month review"],
    clinical_reasoning:
      "This is mock content returned because the Python AI gateway is " +
      "disabled or unreachable. Treat the values as placeholders only.",
  };
};

module.exports = {
  generateMockTreatmentPlan,
};
