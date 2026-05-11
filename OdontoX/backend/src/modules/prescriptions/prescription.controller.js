const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listPrescriptions,
  getPrescriptionById,
  createPrescription,
  updatePrescriptionStatus,
  addPrescriptionItem,
  updatePrescriptionItem,
  deletePrescriptionItem,
  createMedicationSchedule,
  updateMedicationSchedule,
  deleteMedicationSchedule,
} = require("./prescription.service");

const getPrescriptions = asyncHandler(async (req, res) => {
  const data = await listPrescriptions(req.user);
  res.status(200).json({ success: true, message: "Prescriptions fetched successfully", data });
});

const getPrescription = asyncHandler(async (req, res) => {
  const data = await getPrescriptionById({ prescriptionId: req.params.id, user: req.user });
  res.status(200).json({ success: true, message: "Prescription fetched successfully", data });
});

const createPrescriptionHandler = asyncHandler(async (req, res) => {
  const { patient_id, source, title, description, status } = req.body;
  if (!patient_id || !source) {
    throw new ApiError(400, "patient_id and source are required");
  }
  const data = await createPrescription({
    patient_id,
    created_by: req.user.id,
    source,
    title,
    description,
    status,
  });
  res.status(201).json({ success: true, message: "Prescription created successfully", data });
});

const updatePrescriptionStatusHandler = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) {
    throw new ApiError(400, "status is required");
  }
  const data = await updatePrescriptionStatus({
    prescriptionId: req.params.id,
    user: req.user,
    status,
  });
  res.status(200).json({ success: true, message: "Prescription status updated successfully", data });
});

const addPrescriptionItemHandler = asyncHandler(async (req, res) => {
  const { medicine_id, dosage, instructions } = req.body;
  if (!medicine_id) {
    throw new ApiError(400, "medicine_id is required");
  }
  const data = await addPrescriptionItem({
    prescriptionId: req.params.id,
    user: req.user,
    medicine_id,
    dosage,
    instructions,
  });
  res.status(201).json({ success: true, message: "Prescription item added successfully", data });
});

const updatePrescriptionItemHandler = asyncHandler(async (req, res) => {
  const { medicine_id, dosage, instructions } = req.body;
  if (!medicine_id) {
    throw new ApiError(400, "medicine_id is required");
  }
  const data = await updatePrescriptionItem({
    prescriptionId: req.params.id,
    itemId: req.params.itemId,
    user: req.user,
    medicine_id,
    dosage,
    instructions,
  });
  res.status(200).json({ success: true, message: "Prescription item updated successfully", data });
});

const deletePrescriptionItemHandler = asyncHandler(async (req, res) => {
  const data = await deletePrescriptionItem({
    prescriptionId: req.params.id,
    itemId: req.params.itemId,
    user: req.user,
  });
  res.status(200).json({ success: true, message: "Prescription item deleted successfully", data });
});

const createMedicationScheduleHandler = asyncHandler(async (req, res) => {
  const { start_date, duration_days, days_of_week, color } = req.body;
  if (!start_date || !duration_days) {
    throw new ApiError(400, "start_date and duration_days are required");
  }
  const data = await createMedicationSchedule({
    itemId: req.params.itemId,
    start_date,
    duration_days,
    days_of_week,
    color,
  });
  res.status(201).json({ success: true, message: "Medication schedule created successfully", data });
});

const updateMedicationScheduleHandler = asyncHandler(async (req, res) => {
  const { start_date, duration_days, days_of_week, color } = req.body;
  if (!start_date || !duration_days) {
    throw new ApiError(400, "start_date and duration_days are required");
  }
  const data = await updateMedicationSchedule({
    itemId: req.params.itemId,
    scheduleId: req.params.scheduleId,
    start_date,
    duration_days,
    days_of_week,
    color,
  });
  res.status(200).json({ success: true, message: "Medication schedule updated successfully", data });
});

const deleteMedicationScheduleHandler = asyncHandler(async (req, res) => {
  const data = await deleteMedicationSchedule({
    itemId: req.params.itemId,
    scheduleId: req.params.scheduleId,
  });
  res.status(200).json({ success: true, message: "Medication schedule deleted successfully", data });
});

module.exports = {
  getPrescriptions,
  getPrescription,
  createPrescriptionHandler,
  updatePrescriptionStatusHandler,
  addPrescriptionItemHandler,
  updatePrescriptionItemHandler,
  deletePrescriptionItemHandler,
  createMedicationScheduleHandler,
  updateMedicationScheduleHandler,
  deleteMedicationScheduleHandler,
};
