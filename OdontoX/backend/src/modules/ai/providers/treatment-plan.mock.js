const generateMockTreatmentPlan = ({ detections, patientAge }) => {
  const condition = detections?.[0]?.condition_name || "normal";
  return {
    status: "success",
    ai_report: {
      detected_issue: condition,
      procedures: ["Mock Procedure 1", "Mock Procedure 2"],
      medications: ["Mock Medication"],
    },
    daily_schedule: [
      { date: new Date().toISOString().split("T")[0], tasks: ["Clinic Visit (Procedure)", "Take Mock Medication"] },
      { date: new Date(Date.now() + 86400000).toISOString().split("T")[0], tasks: ["Take Mock Medication"] },
    ],
  };
};

module.exports = {
  generateMockTreatmentPlan,
};
