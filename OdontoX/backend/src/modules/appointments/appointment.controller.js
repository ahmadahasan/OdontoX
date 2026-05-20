const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  listTimeSlots,
  createTimeSlot,
  updateTimeSlot,
  listAppointments,
  getAppointmentById,
  createAppointment,
  updateAppointmentStatus,
} = require("./appointment.service");

const getSchedules = asyncHandler(async (req, res) => {
  const data = await listSchedules(req.query);
  res.status(200).json({ success: true, message: "Schedules fetched successfully", data });
});

const createScheduleHandler = asyncHandler(async (req, res) => {
  const {
    clinic_id,
    dentist_id,
    day_of_week,
    start_time,
    end_time,
    slot_duration,
    break_duration,
    break_start_time,
    break_end_time,
  } = req.body;
  if (!clinic_id || !dentist_id || !day_of_week || !start_time || !end_time || !slot_duration) {
    throw new ApiError(400, "Missing required schedule fields");
  }
  const data = await createSchedule({
    clinic_id,
    dentist_id,
    day_of_week,
    start_time,
    end_time,
    slot_duration,
    break_duration,
    break_start_time,
    break_end_time,
  });
  res.status(201).json({ success: true, message: "Schedule created successfully", data });
});

const updateScheduleHandler = asyncHandler(async (req, res) => {
  const data = await updateSchedule({ scheduleId: req.params.id, values: req.body });
  res.status(200).json({ success: true, message: "Schedule updated successfully", data });
});

const deleteScheduleHandler = asyncHandler(async (req, res) => {
  const data = await deleteSchedule(req.params.id);
  res.status(200).json({ success: true, message: "Schedule deleted successfully", data });
});

const getTimeSlots = asyncHandler(async (req, res) => {
  const data = await listTimeSlots(req.query);
  res.status(200).json({ success: true, message: "Time slots fetched successfully", data });
});

const createTimeSlotHandler = asyncHandler(async (req, res) => {
  const { clinic_id, dentist_id, slot_date, start_time, end_time, status, patient_id, note, type } = req.body;
  if (!clinic_id || !dentist_id || !slot_date || !start_time || !end_time) {
    throw new ApiError(400, "Missing required time slot fields");
  }
  const data = await createTimeSlot({
    clinic_id,
    dentist_id,
    slot_date,
    start_time,
    end_time,
    status,
    patient_id,
    note,
    type,
  });
  res.status(201).json({ success: true, message: "Time slot created successfully", data });
});

const updateTimeSlotHandler = asyncHandler(async (req, res) => {
  const data = await updateTimeSlot({ slotId: req.params.id, values: req.body });
  res.status(200).json({ success: true, message: "Time slot updated successfully", data });
});

const getAppointments = asyncHandler(async (req, res) => {
  const data = await listAppointments(req.user);
  res.status(200).json({ success: true, message: "Appointments fetched successfully", data });
});

const getAppointment = asyncHandler(async (req, res) => {
  const data = await getAppointmentById({ appointmentId: req.params.id, user: req.user });
  res.status(200).json({ success: true, message: "Appointment fetched successfully", data });
});

const createAppointmentHandler = asyncHandler(async (req, res) => {
  const { slot_id, patient_id, dentist_id } = req.body;
  if (!slot_id || !patient_id) {
    throw new ApiError(400, "slot_id and patient_id are required");
  }
  const data = await createAppointment({ slot_id, patient_id, dentist_id });
  res.status(201).json({ success: true, message: "Appointment created successfully", data });
});

const updateAppointmentStatusHandler = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) {
    throw new ApiError(400, "status is required");
  }
  const data = await updateAppointmentStatus({
    appointmentId: req.params.id,
    user: req.user,
    status,
  });
  res.status(200).json({ success: true, message: "Appointment updated successfully", data });
});

module.exports = {
  getSchedules,
  createScheduleHandler,
  updateScheduleHandler,
  deleteScheduleHandler,
  getTimeSlots,
  createTimeSlotHandler,
  updateTimeSlotHandler,
  getAppointments,
  getAppointment,
  createAppointmentHandler,
  updateAppointmentStatusHandler,
};
