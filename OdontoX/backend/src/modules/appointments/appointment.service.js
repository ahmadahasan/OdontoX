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
  break_start_time: schedule.break_start_time || null,
  break_end_time: schedule.break_end_time || null,
  created_at: schedule.created_at,
  clinic_name: schedule.clinic?.name || null,
  dentist_name: schedule.dentist?.full_name || null,
});

// ─────────────────────────────────────────────────────────────────────
// Schedule input validation. Accepts strings in "HH:MM" or "HH:MM:SS".
// Returns the canonical 5-letter representation, or throws ApiError.
const VALID_DAYS = new Set(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

const toMinutes = (hhmm) => {
  if (typeof hhmm !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h < 0 || h > 23 || mi < 0 || mi > 59) return null;
  return h * 60 + mi;
};

const validateScheduleWindow = ({
  day_of_week,
  start_time,
  end_time,
  break_start_time,
  break_end_time,
}) => {
  if (day_of_week && !VALID_DAYS.has(String(day_of_week).toLowerCase())) {
    throw new ApiError(
      400,
      `day_of_week must be one of: ${[...VALID_DAYS].join(", ")}`
    );
  }
  const s = toMinutes(start_time);
  const e = toMinutes(end_time);
  if (s === null || e === null) {
    throw new ApiError(400, "start_time and end_time must be HH:MM");
  }
  if (e <= s) {
    throw new ApiError(400, "end_time must be after start_time");
  }
  // Break is optional; if either side is provided, BOTH must be supplied
  // and the window must lie strictly inside the working hours.
  const bs = break_start_time ? toMinutes(break_start_time) : null;
  const be = break_end_time ? toMinutes(break_end_time) : null;
  if ((bs !== null) !== (be !== null)) {
    throw new ApiError(
      400,
      "break_start_time and break_end_time must be provided together"
    );
  }
  if (bs !== null && be !== null) {
    if (be <= bs) {
      throw new ApiError(400, "break_end_time must be after break_start_time");
    }
    if (bs < s || be > e) {
      throw new ApiError(
        400,
        "break window must lie inside working hours (start_time–end_time)"
      );
    }
  }
  return { breakMinutes: bs !== null && be !== null ? be - bs : null };
};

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
  type: slot.type || null,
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
  break_start_time,
  break_end_time,
}) => {
  const { breakMinutes } = validateScheduleWindow({
    day_of_week,
    start_time,
    end_time,
    break_start_time,
    break_end_time,
  });

  const schedule = await Schedule.create({
    clinic_id,
    dentist_id,
    day_of_week: String(day_of_week).toLowerCase(),
    start_time,
    end_time,
    slot_duration,
    // break_duration kept for backward compat with old readers: derived from
    // the explicit start/end window when present, otherwise the legacy field.
    break_duration:
      breakMinutes !== null ? breakMinutes : (break_duration || 0),
    break_start_time: break_start_time || null,
    break_end_time: break_end_time || null,
    created_at: new Date(),
  });

  return mapSchedule(await getScheduleRecord(schedule.id));
};

const updateSchedule = async ({ scheduleId, values }) => {
  const schedule = await getScheduleRecord(scheduleId);

  const { breakMinutes } = validateScheduleWindow({
    day_of_week: values.day_of_week,
    start_time: values.start_time,
    end_time: values.end_time,
    break_start_time: values.break_start_time,
    break_end_time: values.break_end_time,
  });

  await schedule.update({
    clinic_id: values.clinic_id,
    dentist_id: values.dentist_id,
    day_of_week: String(values.day_of_week).toLowerCase(),
    start_time: values.start_time,
    end_time: values.end_time,
    slot_duration: values.slot_duration,
    break_duration:
      breakMinutes !== null ? breakMinutes : (values.break_duration || 0),
    break_start_time: values.break_start_time || null,
    break_end_time: values.break_end_time || null,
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
  type = "appointment",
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
    type,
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
