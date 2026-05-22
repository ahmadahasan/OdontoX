const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listPatients,
  getPatientByUserId,
  acceptClinicInvite,
  assignPatientClinic,
  listMyClinicChatOptions,
  listMyClinicConversations,
  createOrGetMyClinicConversation,
  getMyClinicConversation,
  getMyClinicConversationBySessionId,
  listMyClinicMessagesBySession,
  listMyClinicMessages,
  sendMyClinicMessageToSession,
  sendMyClinicMessage,
  requestXrayReview,
  getMyXrayReviewRequest,
  putMyDoctorRating,
  putMyClinicRating,
  listMyMedicationSchedules,
  createMyMedicationSchedule,
  deleteMyMedicationSchedule,
  deleteMyMedicationScheduleOccurrence,
  editMyMedicationScheduleOccurrence,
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

const getMyClinicChatOptionsHandler = asyncHandler(async (req, res) => {
  const data = await listMyClinicChatOptions({ userId: req.user.id });
  res.status(200).json({ success: true, message: "Clinic chat options fetched successfully", data });
});

const getMyClinicConversationsHandler = asyncHandler(async (req, res) => {
  const data = await listMyClinicConversations({ userId: req.user.id });
  res.status(200).json({ success: true, message: "Clinic conversations fetched successfully", data });
});

const createMyClinicConversationHandler = asyncHandler(async (req, res) => {
  const { clinic_id, dentist_id } = req.body || {};
  const data = await createOrGetMyClinicConversation({
    userId: req.user.id,
    clinicId: clinic_id,
    dentistId: dentist_id,
  });
  res.status(201).json({ success: true, message: "Clinic conversation created successfully", data });
});

const getMyClinicMessagesHandler = asyncHandler(async (req, res) => {
  const data = await listMyClinicMessages({ userId: req.user.id });
  res.status(200).json({ success: true, message: "Clinic messages fetched successfully", data });
});

const getMyClinicConversationBySessionHandler = asyncHandler(async (req, res) => {
  const data = await getMyClinicConversationBySessionId({
    userId: req.user.id,
    sessionId: req.params.sessionId,
  });
  res.status(200).json({ success: true, message: "Clinic conversation fetched successfully", data });
});

const getMyClinicConversationMessagesHandler = asyncHandler(async (req, res) => {
  const data = await listMyClinicMessagesBySession({
    userId: req.user.id,
    sessionId: req.params.sessionId,
  });
  res.status(200).json({ success: true, message: "Clinic conversation messages fetched successfully", data });
});

const sendMyClinicMessageHandler = asyncHandler(async (req, res) => {
  const data = await sendMyClinicMessage({
    userId: req.user.id,
    body: req.body.body,
  });
  res.status(201).json({ success: true, message: "Clinic message sent successfully", data });
});

const sendMyClinicConversationMessageHandler = asyncHandler(async (req, res) => {
  const data = await sendMyClinicMessageToSession({
    userId: req.user.id,
    sessionId: req.params.sessionId,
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

const deleteMyMedicationScheduleOccurrenceHandler = asyncHandler(async (req, res) => {
  const data = await deleteMyMedicationScheduleOccurrence({
    userId: req.user.id,
    scheduleId: req.params.scheduleId,
    occurrenceDate: req.params.occurrenceDate,
  });
  res.status(200).json({ success: true, message: "Medication occurrence deleted successfully", data });
});

const editMyMedicationScheduleOccurrenceHandler = asyncHandler(async (req, res) => {
  const data = await editMyMedicationScheduleOccurrence({
    userId: req.user.id,
    scheduleId: req.params.scheduleId,
    occurrenceDate: req.params.occurrenceDate,
    payload: req.body || {},
  });
  res.status(200).json({ success: true, message: "Medication occurrence updated successfully", data });
});

const requestXrayReviewHandler = asyncHandler(async (req, res) => {
  const data = await requestXrayReview({
    userId: req.user.id,
    xrayId: req.params.xrayId,
    dentistId: req.body.dentist_id,
    note: req.body.note,
  });

  const alreadyRequested = data.state === "already_requested";
  res.status(alreadyRequested ? 200 : 201).json({
    success: true,
    message: alreadyRequested
      ? "Doctor review was already requested"
      : "Doctor review requested successfully",
    data,
  });
});

const getMyXrayReviewRequestHandler = asyncHandler(async (req, res) => {
  const data = await getMyXrayReviewRequest({
    userId: req.user.id,
    xrayId: req.params.xrayId,
  });

  res.status(200).json({
    success: true,
    message: "Doctor review request fetched successfully",
    data,
  });
});

const putMyDoctorRatingHandler = asyncHandler(async (req, res) => {
  const data = await putMyDoctorRating({
    userId: req.user.id,
    dentistId: req.params.dentistId,
    rating: req.body.rating,
    comment: req.body.comment,
  });
  res.status(200).json({ success: true, message: "Doctor rating saved successfully", data });
});

const putMyClinicRatingHandler = asyncHandler(async (req, res) => {
  const data = await putMyClinicRating({
    userId: req.user.id,
    clinicId: req.params.clinicId,
    rating: req.body.rating,
    comment: req.body.comment,
  });
  res.status(200).json({ success: true, message: "Clinic rating saved successfully", data });
});

module.exports = {
  getPatients,
  getPatient,
  acceptClinicInviteHandler,
  assignPatientClinicHandler,
  getMyClinicChatOptionsHandler,
  getMyClinicConversationsHandler,
  createMyClinicConversationHandler,
  getMyClinicConversationHandler,
  getMyClinicConversationBySessionHandler,
  getMyClinicConversationMessagesHandler,
  getMyClinicMessagesHandler,
  sendMyClinicConversationMessageHandler,
  sendMyClinicMessageHandler,
  requestXrayReviewHandler,
  getMyXrayReviewRequestHandler,
  putMyDoctorRatingHandler,
  putMyClinicRatingHandler,
  getMyMedicationSchedulesHandler,
  createMyMedicationScheduleHandler,
  deleteMyMedicationScheduleHandler,
  deleteMyMedicationScheduleOccurrenceHandler,
  editMyMedicationScheduleOccurrenceHandler,
};
