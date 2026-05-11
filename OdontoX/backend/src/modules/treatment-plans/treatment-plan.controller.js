const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listTreatmentPlans,
  getTreatmentPlanById,
  createTreatmentPlan,
  updateTreatmentPlan,
  deleteTreatmentPlan,
  addMedication,
  updateMedication,
  deleteMedication,
} = require("./treatment-plan.service");

const getTreatmentPlans = asyncHandler(async (req, res) => {
  const data = await listTreatmentPlans(req.user);
  res.status(200).json({ success: true, message: "Treatment plans fetched successfully", data });
});

const getTreatmentPlan = asyncHandler(async (req, res) => {
  const data = await getTreatmentPlanById({ planId: req.params.id, user: req.user });
  res.status(200).json({ success: true, message: "Treatment plan fetched successfully", data });
});

const createTreatmentPlanHandler = asyncHandler(async (req, res) => {
  const { patient_id, dentist_id, diagnosis_summary, plan_text, medications = [] } = req.body;
  if (!patient_id || !dentist_id || !diagnosis_summary || !plan_text) {
    throw new ApiError(400, "patient_id, dentist_id, diagnosis_summary, and plan_text are required");
  }
  const data = await createTreatmentPlan({
    patient_id,
    dentist_id,
    diagnosis_summary,
    plan_text,
    medications: Array.isArray(medications) ? medications : [],
  });
  res.status(201).json({ success: true, message: "Treatment plan created successfully", data });
});

const updateTreatmentPlanHandler = asyncHandler(async (req, res) => {
  const { diagnosis_summary, plan_text } = req.body;
  if (!diagnosis_summary || !plan_text) {
    throw new ApiError(400, "diagnosis_summary and plan_text are required");
  }
  const data = await updateTreatmentPlan({
    planId: req.params.id,
    user: req.user,
    diagnosis_summary,
    plan_text,
  });
  res.status(200).json({ success: true, message: "Treatment plan updated successfully", data });
});

const deleteTreatmentPlanHandler = asyncHandler(async (req, res) => {
  const data = await deleteTreatmentPlan({ planId: req.params.id, user: req.user });
  res.status(200).json({ success: true, message: "Treatment plan deleted successfully", data });
});

const addMedicationHandler = asyncHandler(async (req, res) => {
  const { med_name, dosage, instructions, days_per_week, times_per_day, duration_days, start_date, color } = req.body;
  if (!med_name) {
    throw new ApiError(400, "med_name is required");
  }
  const data = await addMedication({
    planId: req.params.id,
    user: req.user,
    med_name,
    dosage,
    instructions,
    days_per_week,
    times_per_day,
    duration_days,
    start_date,
    color,
  });
  res.status(201).json({ success: true, message: "Medication added successfully", data });
});

const updateMedicationHandler = asyncHandler(async (req, res) => {
  const { med_name, dosage, instructions, days_per_week, times_per_day, duration_days, start_date, color } = req.body;
  if (!med_name) {
    throw new ApiError(400, "med_name is required");
  }
  const data = await updateMedication({
    planId: req.params.id,
    medicationId: req.params.medicationId,
    user: req.user,
    med_name,
    dosage,
    instructions,
    days_per_week,
    times_per_day,
    duration_days,
    start_date,
    color,
  });
  res.status(200).json({ success: true, message: "Medication updated successfully", data });
});

const deleteMedicationHandler = asyncHandler(async (req, res) => {
  const data = await deleteMedication({
    planId: req.params.id,
    medicationId: req.params.medicationId,
    user: req.user,
  });
  res.status(200).json({ success: true, message: "Medication deleted successfully", data });
});

module.exports = {
  getTreatmentPlans,
  getTreatmentPlan,
  createTreatmentPlanHandler,
  updateTreatmentPlanHandler,
  deleteTreatmentPlanHandler,
  addMedicationHandler,
  updateMedicationHandler,
  deleteMedicationHandler,
};
