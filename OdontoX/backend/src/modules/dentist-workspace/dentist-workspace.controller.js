const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const service = require("./dentist-workspace.service");

const send = (res, status, message, data) =>
  res.status(status).json({ success: true, message, data });

const getDashboard = asyncHandler(async (req, res) => {
  const data = await service.getDashboard({ dentistId: req.user.id, query: req.query });
  send(res, 200, "Dentist dashboard fetched successfully", data);
});

const getPatients = asyncHandler(async (req, res) => {
  const data = await service.listMyPatients({ dentistId: req.user.id, query: req.query });
  send(res, 200, "Dentist patients fetched successfully", data);
});

const searchPatients = asyncHandler(async (req, res) => {
  const result = await service.searchPatientsForInvite({ dentistId: req.user.id, query: req.query });
  const data = Array.isArray(result) ? result : result.rows;
  const meta = Array.isArray(result) ? undefined : result.meta;
  res.status(200).json({
    success: true,
    message:
      meta?.search_unavailable_reason === "clinic_unassigned"
        ? "Patient search is unavailable until your dentist account is assigned to a clinic."
        : "Patients fetched successfully",
    data,
    ...(meta ? { meta } : {}),
  });
});

const invitePatient = asyncHandler(async (req, res) => {
  const data = await service.invitePatientToClinic({
    dentistId: req.user.id,
    patientId: req.body.patient_id,
  });
  send(res, 201, "Patient invite sent successfully", data);
});

const getSpecialists = asyncHandler(async (req, res) => {
  const result = await service.listSameClinicSpecialists({ dentistId: req.user.id, query: req.query });
  res.status(200).json({
    success: true,
    message:
      result.meta?.search_unavailable_reason === "clinic_unassigned"
        ? "Specialist referrals are unavailable until your dentist account is assigned to a clinic."
        : "Clinic specialists fetched successfully",
    data: result.rows,
    ...(result.meta ? { meta: result.meta } : {}),
  });
});

const getPatient = asyncHandler(async (req, res) => {
  const data = await service.getMyPatient({
    dentistId: req.user.id,
    patientId: req.params.patientId,
  });
  send(res, 200, "Dentist patient fetched successfully", data);
});

const getConversations = asyncHandler(async (req, res) => {
  const data = await service.listMyConversations({ dentistId: req.user.id, query: req.query });
  send(res, 200, "Dentist conversations fetched successfully", data);
});

const getConversationMessages = asyncHandler(async (req, res) => {
  const data = await service.listMyConversationMessages({
    dentistId: req.user.id,
    sessionId: req.params.sessionId,
  });
  send(res, 200, "Dentist conversation messages fetched successfully", data);
});

const sendConversationMessage = asyncHandler(async (req, res) => {
  const data = await service.sendMyConversationMessage({
    dentistId: req.user.id,
    sessionId: req.params.sessionId,
    body: req.body.body,
  });
  send(res, 201, "Dentist message sent successfully", data);
});

const getAppointments = asyncHandler(async (req, res) => {
  const data = await service.listMyAppointments({ dentistId: req.user.id, query: req.query });
  send(res, 200, "Dentist appointments fetched successfully", data);
});

const updateAppointmentStatus = asyncHandler(async (req, res) => {
  if (!req.body.status) {
    throw new ApiError(400, "status is required");
  }

  const data = await service.updateAppointmentStatus({
    appointmentId: req.params.appointmentId,
    user: req.user,
    status: req.body.status,
  });
  send(res, 200, "Dentist appointment status updated successfully", data);
});

const getSchedules = asyncHandler(async (req, res) => {
  const data = await service.listMySchedules({ dentistId: req.user.id, query: req.query });
  send(res, 200, "Dentist schedules fetched successfully", data);
});

const createSchedule = asyncHandler(async (req, res) => {
  const data = await service.createMySchedule({ dentistId: req.user.id, payload: req.body });
  send(res, 201, "Dentist schedule created successfully", data);
});

const updateSchedule = asyncHandler(async (req, res) => {
  const data = await service.updateMySchedule({
    dentistId: req.user.id,
    scheduleId: req.params.scheduleId,
    payload: req.body,
  });
  send(res, 200, "Dentist schedule updated successfully", data);
});

const deleteSchedule = asyncHandler(async (req, res) => {
  const data = await service.deleteMySchedule({
    dentistId: req.user.id,
    scheduleId: req.params.scheduleId,
  });
  send(res, 200, "Dentist schedule deleted successfully", data);
});

const getSlots = asyncHandler(async (req, res) => {
  const data = await service.listMySlots({ dentistId: req.user.id, query: req.query });
  send(res, 200, "Dentist slots fetched successfully", data);
});

const createSlot = asyncHandler(async (req, res) => {
  const data = await service.createMySlot({ dentistId: req.user.id, payload: req.body });
  send(res, 201, "Dentist slot created successfully", data);
});

const updateSlot = asyncHandler(async (req, res) => {
  const data = await service.updateMySlot({
    dentistId: req.user.id,
    slotId: req.params.slotId,
    payload: req.body,
  });
  send(res, 200, "Dentist slot updated successfully", data);
});

const getReviewQueue = asyncHandler(async (req, res) => {
  const data = await service.listReviewQueue({ dentistId: req.user.id, query: req.query });
  send(res, 200, "Dentist review queue fetched successfully", data);
});

const createReview = asyncHandler(async (req, res) => {
  const data = await service.createMyReview({
    dentistId: req.user.id,
    xrayId: req.params.xrayId,
    payload: req.body,
  });
  send(res, 201, "Dentist review created successfully", data);
});

const updateReview = asyncHandler(async (req, res) => {
  const data = await service.updateMyReview({
    dentistId: req.user.id,
    reviewId: req.params.reviewId,
    payload: req.body,
  });
  send(res, 200, "Dentist review updated successfully", data);
});

const getPatientXrays = asyncHandler(async (req, res) => {
  const data = await service.listPatientXrays({
    dentistId: req.user.id,
    patientId: req.params.patientId,
  });
  send(res, 200, "Patient X-rays fetched successfully", data);
});

const getPatientAiResults = asyncHandler(async (req, res) => {
  const data = await service.listPatientAiResults({
    dentistId: req.user.id,
    patientId: req.params.patientId,
  });
  send(res, 200, "Patient AI results fetched successfully", data);
});

const getPatientPrescriptions = asyncHandler(async (req, res) => {
  const data = await service.listPatientPrescriptions({
    dentistId: req.user.id,
    patientId: req.params.patientId,
  });
  send(res, 200, "Patient prescriptions fetched successfully", data);
});

const getPatientTreatmentPlans = asyncHandler(async (req, res) => {
  const data = await service.listPatientTreatmentPlans({
    dentistId: req.user.id,
    patientId: req.params.patientId,
  });
  send(res, 200, "Patient treatment plans fetched successfully", data);
});

const createTreatmentPlan = asyncHandler(async (req, res) => {
  const data = await service.createMyTreatmentPlan({
    dentistId: req.user.id,
    patientId: req.params.patientId,
    payload: req.body,
  });
  send(res, 201, "Patient treatment plan created successfully", data);
});

const createPrescription = asyncHandler(async (req, res) => {
  const data = await service.createMyPrescription({
    dentistId: req.user.id,
    patientId: req.params.patientId,
    payload: req.body,
  });
  send(res, 201, "Patient prescription created successfully", data);
});

const createReferral = asyncHandler(async (req, res) => {
  const data = await service.createMyReferral({
    dentistId: req.user.id,
    xrayId: req.params.xrayId,
    payload: req.body,
  });
  send(res, 201, "Dentist referral created successfully", data);
});

module.exports = {
  getDashboard,
  getPatients,
  searchPatients,
  invitePatient,
  getSpecialists,
  getPatient,
  getConversations,
  getConversationMessages,
  sendConversationMessage,
  getAppointments,
  updateAppointmentStatus,
  getSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  getSlots,
  createSlot,
  updateSlot,
  getReviewQueue,
  createReview,
  updateReview,
  getPatientXrays,
  getPatientAiResults,
  getPatientPrescriptions,
  getPatientTreatmentPlans,
  createTreatmentPlan,
  createPrescription,
  createReferral,
};
