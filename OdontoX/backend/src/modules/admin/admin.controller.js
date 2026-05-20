const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const service = require("./admin.service");

const send = (res, status, message, data) =>
  res.status(status).json({ success: true, message, data });

const requireFields = (payload, fields) => {
  const missing = fields.filter((field) => !payload[field]);
  if (missing.length > 0) {
    throw new ApiError(400, `Missing required fields: ${missing.join(", ")}`);
  }
};

const getDashboard = asyncHandler(async (req, res) => {
  send(res, 200, "Admin dashboard fetched successfully", await service.getDashboard());
});

const getUsers = asyncHandler(async (req, res) => {
  send(res, 200, "Admin users fetched successfully", await service.listUsers(req.query));
});

const createUser = asyncHandler(async (req, res) => {
  requireFields(req.body, ["role", "full_name", "email"]);
  if (req.body.role !== "dentist") {
    requireFields(req.body, ["password"]);
  }
  if (req.body.role === "dentist") {
    requireFields(req.body, ["license_number"]);
  }
  send(res, 201, "Admin user created successfully", await service.createUser(req.body));
});

const getUser = asyncHandler(async (req, res) => {
  send(res, 200, "Admin user fetched successfully", await service.getUser(req.params.userId));
});

const updateUser = asyncHandler(async (req, res) => {
  const data = await service.updateUser({ userId: req.params.userId, payload: req.body });
  send(res, 200, "Admin user updated successfully", data);
});

const updateUserStatus = asyncHandler(async (req, res) => {
  if (typeof req.body.is_active !== "boolean") {
    throw new ApiError(400, "is_active boolean is required");
  }
  const data = await service.updateUserStatus({
    userId: req.params.userId,
    is_active: req.body.is_active,
  });
  send(res, 200, "Admin user status updated successfully", data);
});

const getDentists = asyncHandler(async (req, res) => {
  send(res, 200, "Admin dentists fetched successfully", await service.listDentists(req.query));
});

const getDentist = asyncHandler(async (req, res) => {
  send(res, 200, "Admin dentist fetched successfully", await service.getDentist(req.params.dentistId));
});

const updateDentist = asyncHandler(async (req, res) => {
  const data = await service.updateDentist({
    dentistId: req.params.dentistId,
    payload: req.body,
  });
  send(res, 200, "Admin dentist updated successfully", data);
});

const assignDentistClinic = asyncHandler(async (req, res) => {
  requireFields(req.body, ["clinic_id"]);
  const data = await service.assignDentistClinic({
    dentistId: req.params.dentistId,
    clinicId: req.body.clinic_id,
  });
  send(res, 200, "Admin dentist clinic updated successfully", data);
});

const getPatients = asyncHandler(async (req, res) => {
  send(res, 200, "Admin patients fetched successfully", await service.listPatients(req.query));
});

const getPatient = asyncHandler(async (req, res) => {
  send(res, 200, "Admin patient fetched successfully", await service.getPatient(req.params.patientId));
});

const assignPatientClinic = asyncHandler(async (req, res) => {
  requireFields(req.body, ["clinic_id"]);
  const data = await service.assignPatientClinic({
    patientId: req.params.patientId,
    clinicId: req.body.clinic_id,
    adminId: req.user.id,
  });
  send(res, 200, "Admin patient clinic updated successfully", data);
});

const getAppointments = asyncHandler(async (req, res) => {
  send(res, 200, "Admin appointments fetched successfully", await service.listAppointments(req.query));
});

const updateAppointmentStatus = asyncHandler(async (req, res) => {
  requireFields(req.body, ["status"]);
  const data = await service.updateAppointmentStatus({
    appointmentId: req.params.appointmentId,
    user: req.user,
    status: req.body.status,
  });
  send(res, 200, "Admin appointment status updated successfully", data);
});

const getSchedules = asyncHandler(async (req, res) => {
  send(res, 200, "Admin schedules fetched successfully", await service.listAdminSchedules(req.query));
});

const createSchedule = asyncHandler(async (req, res) => {
  requireFields(req.body, ["clinic_id", "dentist_id", "day_of_week", "start_time", "end_time", "slot_duration"]);
  send(res, 201, "Admin schedule created successfully", await service.createAdminSchedule(req.body));
});

const updateSchedule = asyncHandler(async (req, res) => {
  const data = await service.updateAdminSchedule({
    scheduleId: req.params.scheduleId,
    payload: req.body,
  });
  send(res, 200, "Admin schedule updated successfully", data);
});

const deleteSchedule = asyncHandler(async (req, res) => {
  send(res, 200, "Admin schedule deleted successfully", await service.deleteAdminSchedule(req.params.scheduleId));
});

const previewDoctorSlots = asyncHandler(async (req, res) => {
  requireFields(req.body, ["date_from", "date_to"]);
  send(
    res,
    200,
    "Doctor slots preview generated successfully",
    await service.previewDoctorSlotGeneration({
      dentistId: req.params.dentistId,
      dateFrom: req.body.date_from,
      dateTo: req.body.date_to,
    })
  );
});

const generateDoctorSlots = asyncHandler(async (req, res) => {
  requireFields(req.body, ["date_from", "date_to"]);
  send(
    res,
    201,
    "Doctor slots generated successfully",
    await service.generateDoctorSlots({
      dentistId: req.params.dentistId,
      dateFrom: req.body.date_from,
      dateTo: req.body.date_to,
    })
  );
});

const getXrays = asyncHandler(async (req, res) => {
  send(res, 200, "Admin X-rays fetched successfully", await service.listXrays(req.query));
});

const getAiRuns = asyncHandler(async (req, res) => {
  send(res, 200, "Admin AI runs fetched successfully", await service.listAiRuns(req.query));
});

const getAiRun = asyncHandler(async (req, res) => {
  send(res, 200, "Admin AI run fetched successfully", await service.getAiRun(req.params.runId));
});

const getReports = asyncHandler(async (req, res) => {
  send(res, 200, "Admin reports fetched successfully", await service.listReports(req.query));
});

const getMessageReports = asyncHandler(async (req, res) => {
  send(
    res,
    200,
    "Admin message reports fetched successfully",
    await service.listAdminMessageReports({ actorId: req.user.id, query: req.query })
  );
});

const updateMessageReport = asyncHandler(async (req, res) => {
  const data = await service.updateAdminMessageReport({
    actorId: req.user.id,
    reportId: req.params.reportId,
    payload: req.body,
  });
  send(res, 200, "Admin message report updated successfully", data);
});

const getDoctorAiFeedback = asyncHandler(async (req, res) => {
  send(
    res,
    200,
    "Doctor AI feedback fetched successfully",
    await service.listDoctorAiFeedback()
  );
});

const getDoctorAiFeedbackImage = asyncHandler(async (req, res) => {
  const { absolutePath } = await service.getDoctorAiFeedbackFile({
    feedbackId: req.params.feedbackId,
    kind: "original",
  });
  res.sendFile(absolutePath);
});

const getDoctorAiFeedbackAnnotatedImage = asyncHandler(async (req, res) => {
  const { absolutePath } = await service.getDoctorAiFeedbackFile({
    feedbackId: req.params.feedbackId,
    kind: "annotated",
  });
  res.sendFile(absolutePath);
});

const getCustomerCareFeedback = asyncHandler(async (req, res) => {
  send(
    res,
    200,
    "Customer care feedback fetched successfully",
    await service.listCustomerCareFeedback(req.query)
  );
});

const getActivityLogs = asyncHandler(async (req, res) => {
  send(res, 200, "Admin activity logs fetched successfully", await service.listAdminActivityLogs(req.query));
});

const getActivityLog = asyncHandler(async (req, res) => {
  send(res, 200, "Admin activity log fetched successfully", await service.getAdminActivityLog(req.params.id));
});

module.exports = {
  getDashboard,
  getUsers,
  createUser,
  getUser,
  updateUser,
  updateUserStatus,
  getDentists,
  getDentist,
  updateDentist,
  assignDentistClinic,
  getPatients,
  getPatient,
  assignPatientClinic,
  getAppointments,
  updateAppointmentStatus,
  getSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  previewDoctorSlots,
  generateDoctorSlots,
  getXrays,
  getAiRuns,
  getAiRun,
  getReports,
  getMessageReports,
  updateMessageReport,
  getDoctorAiFeedback,
  getDoctorAiFeedbackImage,
  getDoctorAiFeedbackAnnotatedImage,
  getCustomerCareFeedback,
  getActivityLogs,
  getActivityLog,
};
