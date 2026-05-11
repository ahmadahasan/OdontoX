const ApiError = require("../../utils/ApiError");
const { bookAppointment } = require("../../services/appointment-booking.service");
const { Appointment, Clinic, Schedule, TimeSlot, User } = require("../../models");

const mapSchedule = (schedule) => ({
  id: Number(schedule.id),
  clinic_id: schedule.clinic_id ? Number(schedule.clinic_id) : null,
  dentist_id: schedule.dentist_id ? Number(schedule.dentist_id) : null,
  day_of_week: schedule.day_of_week,
  start_time: schedule.start_time,
  end_time: schedule.end_time,
  slot_duration: schedule.slot_duration,
  break_duration: schedule.break_duration,
  created_at: schedule.created_at,
  clinic_name: schedule.clinic?.name || null,
  dentist_name: schedule.dentist?.full_name || null,
});

const mapTimeSlot = (slot) => ({
  id: Number(slot.id),
  clinic_id: slot.clinic_id ? Number(slot.clinic_id) : null,
  dentist_id: slot.dentist_id ? Number(slot.dentist_id) : null,
  slot_date: slot.slot_date,
  start_time: slot.start_time,
  end_time: slot.end_time,
  status: slot.status,
  patient_id: slot.patient_id ? Number(slot.patient_id) : null,
  note: slot.note,
  created_at: slot.created_at,
  clinic_name: slot.clinic?.name || null,
  dentist_name: slot.dentist?.full_name || null,
  patient_name: slot.patient?.full_name || null,
});

const mapAppointment = (appointment) => ({
  id: Number(appointment.id),
  slot_id: appointment.slot_id ? Number(appointment.slot_id) : null,
  patient_id: appointment.patient_id ? Number(appointment.patient_id) : null,
  dentist_id: appointment.dentist_id ? Number(appointment.dentist_id) : null,
  status: appointment.status,
  created_at: appointment.created_at,
  slot_date: appointment.slot?.slot_date || null,
  start_time: appointment.slot?.start_time || null,
  end_time: appointment.slot?.end_time || null,
  clinic_id: appointment.slot?.clinic_id ? Number(appointment.slot.clinic_id) : null,
  patient_name: appointment.patient?.full_name || null,
  dentist_name: appointment.dentist?.full_name || null,
});

const getScheduleRecord = async (scheduleId) => {
  const schedule = await Schedule.findByPk(scheduleId, {
    include: [
      { model: Clinic, as: "clinic", required: false },
      { model: User, as: "dentist", required: false },
    ],
  });

  if (!schedule) {
    throw new ApiError(404, "Schedule not found");
  }

  return schedule;
};

const getTimeSlotRecord = async (slotId) => {
  const slot = await TimeSlot.findByPk(slotId, {
    include: [
      { model: Clinic, as: "clinic", required: false },
      { model: User, as: "dentist", required: false },
      { model: User, as: "patient", required: false },
    ],
  });

  if (!slot) {
    throw new ApiError(404, "Time slot not found");
  }

  return slot;
};

const getAppointmentRecord = async (appointmentId) => {
  const appointment = await Appointment.findByPk(appointmentId, {
    include: [
      {
        model: TimeSlot,
        as: "slot",
        required: true,
      },
      { model: User, as: "patient", required: false },
      { model: User, as: "dentist", required: false },
    ],
  });

  if (!appointment) {
    throw new ApiError(404, "Appointment not found");
  }

  return appointment;
};

const listSchedules = async ({ clinic_id, dentist_id }) => {
  const where = {};
  if (clinic_id) {
    where.clinic_id = clinic_id;
  }
  if (dentist_id) {
    where.dentist_id = dentist_id;
  }

  const schedules = await Schedule.findAll({
    where,
    include: [
      { model: Clinic, as: "clinic", required: false },
      { model: User, as: "dentist", required: false },
    ],
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  return schedules.map(mapSchedule);
};

const createSchedule = async ({
  clinic_id,
  dentist_id,
  day_of_week,
  start_time,
  end_time,
  slot_duration,
  break_duration,
}) => {
  const schedule = await Schedule.create({
    clinic_id,
    dentist_id,
    day_of_week,
    start_time,
    end_time,
    slot_duration,
    break_duration: break_duration || 5,
    created_at: new Date(),
  });

  return mapSchedule(await getScheduleRecord(schedule.id));
};

const updateSchedule = async ({ scheduleId, values }) => {
  const schedule = await getScheduleRecord(scheduleId);
  await schedule.update({
    clinic_id: values.clinic_id,
    dentist_id: values.dentist_id,
    day_of_week: values.day_of_week,
    start_time: values.start_time,
    end_time: values.end_time,
    slot_duration: values.slot_duration,
    break_duration: values.break_duration || 5,
  });

  return mapSchedule(await getScheduleRecord(scheduleId));
};

const deleteSchedule = async (scheduleId) => {
  const schedule = await getScheduleRecord(scheduleId);
  await schedule.destroy();
  return { id: Number(scheduleId), deleted: true };
};

const listTimeSlots = async ({ clinic_id, dentist_id, date, status }) => {
  const where = {};
  if (clinic_id) {
    where.clinic_id = clinic_id;
  }
  if (dentist_id) {
    where.dentist_id = dentist_id;
  }
  if (date) {
    where.slot_date = date;
  }
  if (status) {
    where.status = status;
  }

  const slots = await TimeSlot.findAll({
    where,
    include: [
      { model: Clinic, as: "clinic", required: false },
      { model: User, as: "dentist", required: false },
      { model: User, as: "patient", required: false },
    ],
    order: [
      ["slot_date", "ASC"],
      ["start_time", "ASC"],
      ["id", "ASC"],
    ],
  });

  return slots.map(mapTimeSlot);
};

const createTimeSlot = async ({
  clinic_id,
  dentist_id,
  slot_date,
  start_time,
  end_time,
  status = "available",
  patient_id = null,
  note = null,
}) => {
  const slot = await TimeSlot.create({
    clinic_id,
    dentist_id,
    slot_date,
    start_time,
    end_time,
    status,
    patient_id,
    note,
    created_at: new Date(),
    version: 1,
  });

  return mapTimeSlot(await getTimeSlotRecord(slot.id));
};

const updateTimeSlot = async ({ slotId, values }) => {
  const slot = await getTimeSlotRecord(slotId);
  await slot.update({
    clinic_id: values.clinic_id,
    dentist_id: values.dentist_id,
    slot_date: values.slot_date,
    start_time: values.start_time,
    end_time: values.end_time,
    status: values.status,
    patient_id: values.patient_id || null,
    note: values.note || null,
  });

  return mapTimeSlot(await getTimeSlotRecord(slotId));
};

const listAppointments = async (user) => {
  const where = {};
  if (user.role === "patient") {
    where.patient_id = user.id;
  } else if (user.role === "dentist") {
    where.dentist_id = user.id;
  }

  const appointments = await Appointment.findAll({
    where,
    include: [
      { model: TimeSlot, as: "slot", required: true },
      { model: User, as: "patient", required: false },
      { model: User, as: "dentist", required: false },
    ],
    order: [
      [{ model: TimeSlot, as: "slot" }, "slot_date", "DESC"],
      [{ model: TimeSlot, as: "slot" }, "start_time", "DESC"],
      ["id", "DESC"],
    ],
  });

  return appointments.map(mapAppointment);
};

const getAppointmentById = async ({ appointmentId, user }) => {
  const appointment = await getAppointmentRecord(appointmentId);

  if (
    user.role === "patient" &&
    Number(appointment.patient_id) !== Number(user.id)
  ) {
    throw new ApiError(404, "Appointment not found");
  }

  if (
    user.role === "dentist" &&
    Number(appointment.dentist_id) !== Number(user.id)
  ) {
    throw new ApiError(404, "Appointment not found");
  }

  return mapAppointment(appointment);
};

const createAppointment = async ({ slot_id, patient_id, dentist_id }) => {
  const appointment = await bookAppointment({
    actorId: patient_id,
    payload: {
      slot_id,
      patient_id,
      dentist_id,
    },
  });

  return getAppointmentById({
    appointmentId: appointment.id,
    user: { id: patient_id, role: "patient" },
  });
};

const updateAppointmentStatus = async ({ appointmentId, user, status }) => {
  const appointment = await getAppointmentRecord(appointmentId);

  if (
    user.role === "patient" &&
    Number(appointment.patient_id) !== Number(user.id)
  ) {
    throw new ApiError(404, "Appointment not found");
  }

  if (
    user.role === "dentist" &&
    Number(appointment.dentist_id) !== Number(user.id)
  ) {
    throw new ApiError(404, "Appointment not found");
  }

  await appointment.update({ status });

  if (status === "cancelled" && appointment.slot_id) {
    const slot = await TimeSlot.findByPk(appointment.slot_id);
    if (slot) {
      await slot.update({
        status: "available",
        patient_id: null,
        version: (slot.version || 1) + 1,
      });
    }
  }

  return getAppointmentById({ appointmentId, user });
};

module.exports = {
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
};
