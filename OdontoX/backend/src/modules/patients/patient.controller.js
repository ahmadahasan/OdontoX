const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listPatients,
  getPatientByUserId,
  acceptClinicInvite,
  assignPatientClinic,
  getMyClinicConversation,
  listMyClinicMessages,
  sendMyClinicMessage,
  listMyMedicationSchedules,
  createMyMedicationSchedule,
  deleteMyMedicationSchedule,
} = require("./patient.service");

const getPatients = asyncHandler(async (req, res) => {
  const data = await listPatients();
  res.status(200).json({ success: true, message: "Patients fetched successfully", data });
});

const getPatient = asyncHandler(async (req, res) => {
  const data = await getPatientByUserId(req.params.userId);
  res.status(200).json({ success: true, message: "Patient fetched successfully", data });
});

const acceptClinicInviteHandler = asyncHandler(async (req, res) => {
  const data = await acceptClinicInvite({
    userId: req.user.id,
    notificationId: req.params.notificationId,
  });
  res.status(200).json({ success: true, message: "Clinic invite accepted successfully", data });
});

const assignPatientClinicHandler = asyncHandler(async (req, res) => {
  const { clinic_id } = req.body;
  if (typeof clinic_id === "undefined") {
    throw new ApiError(400, "clinic_id is required");
  }
  const data = await assignPatientClinic({
    userId: req.params.userId,
    clinicId: clinic_id,
  });
  res.status(200).json({ success: true, message: "Patient clinic assigned successfully", data });
});

const getMyClinicConversationHandler = asyncHandler(async (req, res) => {
  const data = await getMyClinicConversation({ userId: req.user.id });
  res.status(200).json({ success: true, message: "Clinic conversation fetched successfully", data });
});

const getMyClinicMessagesHandler = asyncHandler(async (req, res) => {
  const data = await listMyClinicMessages({ userId: req.user.id });
  res.status(200).json({ success: true, message: "Clinic messages fetched successfully", data });
});

const sendMyClinicMessageHandler = asyncHandler(async (req, res) => {
  const data = await sendMyClinicMessage({
    userId: req.user.id,
    body: req.body.body,
  });
  res.status(201).json({ success: true, message: "Clinic message sent successfully", data });
});

const getMyMedicationSchedulesHandler = asyncHandler(async (req, res) => {
  const data = await listMyMedicationSchedules({ userId: req.user.id });
  res.status(200).json({ success: true, message: "Medication schedules fetched successfully", data });
});

const createMyMedicationScheduleHandler = asyncHandler(async (req, res) => {
  const data = await createMyMedicationSchedule({
    userId: req.user.id,
    payload: req.body,
  });
  res.status(201).json({ success: true, message: "Medication schedule created successfully", data });
});

const deleteMyMedicationScheduleHandler = asyncHandler(async (req, res) => {
  const data = await deleteMyMedicationSchedule({
    userId: req.user.id,
    scheduleId: req.params.scheduleId,
  });
  res.status(200).json({ success: true, message: "Medication schedule deleted successfully", data });
});

module.exports = {
  getPatients,
  getPatient,
  acceptClinicInviteHandler,
  assignPatientClinicHandler,
  getMyClinicConversationHandler,
  getMyClinicMessagesHandler,
  sendMyClinicMessageHandler,
  getMyMedicationSchedulesHandler,
  createMyMedicationScheduleHandler,
  deleteMyMedicationScheduleHandler,
};
