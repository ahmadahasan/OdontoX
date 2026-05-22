const ApiError = require("../../utils/ApiError");
const {
  ChatSession,
  Clinic,
  ClinicRating,
  DoctorRating,
  MedicationSchedule,
  MedicationScheduleOccurrenceOverride,
  MedicineMaster,
  Message,
  Notification,
  Patient,
  Prescription,
  PrescriptionItem,
  User,
  sequelize,
} = require("../../models");
const { createNotification } = require("../../services/notification.service");
const {
  insertMessageRecord,
  listMessagesBySessionId,
} = require("../messages/message.store");

const MEDICATION_DAY_CODES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MEDICATION_DAY_TO_INDEX = MEDICATION_DAY_CODES.reduce((acc, day, index) => {
  acc[day] = index;
  return acc;
}, {});
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const parseDateOnly = (value) => {
  const raw = String(value || "").trim();
  if (!DATE_ONLY_PATTERN.test(raw)) {
    return null;
  }
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
};

const formatDateOnly = (date) => date.toISOString().slice(0, 10);

const toDateOnlyString = (value) => {
  if (value instanceof Date) {
    return formatDateOnly(value);
  }
  return String(value || "").slice(0, 10);
};

const addDaysDateOnly = (date, days) => {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const normalizeDurationDays = (value) => {
  const duration = Number(value);
  if (!Number.isInteger(duration) || duration <= 0) {
    throw new ApiError(400, "duration_days must be a positive integer");
  }
  return duration;
};

const normalizeMedicationDay = (day) => {
  if (typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6) {
    return { index: day, code: MEDICATION_DAY_CODES[day] };
  }

  const raw = String(day ?? "").trim().toLowerCase();
  if (/^[0-6]$/.test(raw)) {
    const index = Number(raw);
    return { index, code: MEDICATION_DAY_CODES[index] };
  }
  if (Object.prototype.hasOwnProperty.call(MEDICATION_DAY_TO_INDEX, raw)) {
    return { index: MEDICATION_DAY_TO_INDEX[raw], code: raw };
  }
  return null;
};

const normalizeMedicationDays = (days) => {
  if (!Array.isArray(days) || days.length === 0) {
    throw new ApiError(400, "days is required");
  }

  const normalized = [];
  const seen = new Set();
  for (const day of days) {
    const value = normalizeMedicationDay(day);
    if (!value) {
      throw new ApiError(400, "days must contain values from 0-6 or sun-sat");
    }
    if (!seen.has(value.code)) {
      seen.add(value.code);
      normalized.push(value);
    }
  }

  normalized.sort((a, b) => a.index - b.index);
  return normalized;
};

const scheduleHasOccurrence = ({ startDate, durationDays, days, occurrenceDate }) => {
  const start = parseDateOnly(startDate);
  const occurrence = parseDateOnly(occurrenceDate);
  if (!start || !occurrence) {
    return false;
  }

  const end = addDaysDateOnly(start, durationDays - 1);
  if (occurrence < start || occurrence > end) {
    return false;
  }

  return days.some((day) => day.index === occurrence.getUTCDay());
};

const assertScheduleHasAtLeastOneOccurrence = ({ startDate, durationDays, days }) => {
  const start = parseDateOnly(startDate);
  if (!start) {
    throw new ApiError(400, "start_date must be a valid YYYY-MM-DD date");
  }

  for (let offset = 0; offset < durationDays; offset += 1) {
    const date = addDaysDateOnly(start, offset);
    if (days.some((day) => day.index === date.getUTCDay())) {
      return;
    }
  }

  throw new ApiError(400, "Selected weekdays do not occur within the selected duration");
};

const mapPatient = (patient) => ({
  user_id: Number(patient.user_id),
  clinic_id: patient.clinic_id ? Number(patient.clinic_id) : null,
  assigned_at: patient.assigned_at,
  clinic_name: patient.clinic?.name || null,
  full_name: patient.user?.full_name || null,
  email: patient.user?.email || null,
  phone: patient.user?.phone || null,
  created_at: patient.user?.created_at || null,
  updated_at: patient.user?.updated_at || null,
});

const getPatientRecord = async (userId) => {
  const patient = await Patient.findByPk(userId, {
    include: [
      { model: User, as: "user" },
      { model: Clinic, as: "clinic", required: false },
    ],
  });

  if (!patient) {
    throw new ApiError(404, "Patient not found");
  }

  return patient;
};

const listPatients = async () => {
  const patients = await Patient.findAll({
    include: [
      { model: User, as: "user" },
      { model: Clinic, as: "clinic", required: false },
    ],
    order: [[{ model: User, as: "user" }, "full_name", "ASC"]],
  });

  return patients.map(mapPatient);
};

const getPatientByUserId = async (userId) => mapPatient(await getPatientRecord(userId));

const assignPatientClinic = async ({ userId, clinicId, assignedBy = null, transaction = null }) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const [patient] = await Patient.findOrCreate({
    where: { user_id: userId },
    defaults: {
      user_id: userId,
      clinic_id: clinicId,
      assigned_at: new Date(),
      assigned_by: assignedBy,
    },
    transaction,
  });

  if (!patient.isNewRecord) {
    await patient.update({
      clinic_id: clinicId,
      assigned_at: new Date(),
      assigned_by: assignedBy,
    }, { transaction });
  }

  if (transaction) {
    return patient;
  }

  return getPatientByUserId(userId);
};

const acceptClinicInvite = async ({ userId, notificationId }) => {
  const notification = await Notification.findOne({
    where: {
      id: notificationId,
      user_id: userId,
      type: "clinic_invite",
      related_type: "clinic_invite",
    },
  });

  if (!notification) {
    throw new ApiError(404, "Clinic invite not found");
  }

  if (notification.is_read) {
    throw new ApiError(400, "Clinic invite has already been handled");
  }

  const clinicId = notification.related_id;
  if (!clinicId) {
    throw new ApiError(400, "Clinic invite is missing clinic information");
  }

  const dentistIdMatch = String(notification.action_url || "").match(/[?&]dentist_id=(\d+)/);
  const dentistId = dentistIdMatch ? Number(dentistIdMatch[1]) : null;

  await sequelize.transaction(async (transaction) => {
    await assignPatientClinic({
      userId,
      clinicId,
      assignedBy: dentistId,
      transaction,
    });

    if (dentistId) {
      const [session] = await ChatSession.findOrCreate({
        where: {
          type: "patient_dentist",
          patient_id: userId,
          dentist_id: dentistId,
          status: "active",
        },
        defaults: {
          type: "patient_dentist",
          clinic_id: clinicId,
          patient_id: userId,
          dentist_id: dentistId,
          title: "Patient conversation",
          last_message_at: new Date(),
          status: "active",
        },
        transaction,
      });

      await session.update({ clinic_id: clinicId }, { transaction });

      await Notification.create(
        {
          user_id: dentistId,
          type: "clinic_invite_accepted",
          title: "Clinic invite accepted",
          body: "A patient accepted your clinic invitation.",
          related_id: userId,
          related_type: "patient",
          action_url: `/dentist/patients/${userId}`,
          priority: "medium",
          is_read: false,
        },
        { transaction }
      );
    }

    await notification.update({ is_read: true }, { transaction });
  });

  return getPatientByUserId(userId);
};

const parseMessageBodyText = (value) => {
  if (!value) {
    return "";
  }
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed?.text === "string") {
      return parsed.text;
    }
    return value;
  } catch (_error) {
    return value;
  }
};

const mapClinicConversationRow = (row) => ({
  id: Number(row.id),
  clinic_id: row.clinic_id ? Number(row.clinic_id) : null,
  dentist_id: row.dentist_id ? Number(row.dentist_id) : null,
  clinic_name: row.clinic_name || "Your clinic",
  dentist_name: row.dentist_name || "Your dentist",
  dentist_email: row.dentist_email || null,
  dentist_phone: row.dentist_phone || null,
  last_message_at: row.message_created_at || row.last_message_at || row.created_at,
  last_message: parseMessageBodyText(row.last_message_body),
});

const assertPatientCanMessageDentistAtClinic = async ({ userId, dentistId, clinicId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT 1
    FROM appointments a
    JOIN time_slots ts ON ts.id = a.slot_id
    WHERE a.patient_id = :userId
      AND a.dentist_id = :dentistId
      AND ts.clinic_id = :clinicId
      AND a.status <> 'cancelled'
    LIMIT 1
    `,
    { replacements: { userId, dentistId, clinicId } }
  );

  if (rows.length === 0) {
    throw new ApiError(403, "You can only message doctors with reserved appointments.");
  }
};

const assertOwnedClinicConversation = async ({ userId, sessionId }) => {
  const session = await ChatSession.findOne({
    where: {
      id: sessionId,
      type: "patient_dentist",
      patient_id: userId,
      status: "active",
    },
    include: [
      { model: User, as: "dentist", attributes: ["id", "full_name", "email", "phone"] },
      { model: Clinic, as: "clinic", attributes: ["id", "name"] },
    ],
  });

  if (!session) {
    throw new ApiError(404, "Clinic conversation not found");
  }

  if (!session.clinic_id || !session.dentist_id) {
    throw new ApiError(400, "Clinic conversation is missing dentist or clinic data");
  }

  await assertPatientCanMessageDentistAtClinic({
    userId,
    dentistId: Number(session.dentist_id),
    clinicId: Number(session.clinic_id),
  });

  return session;
};

const listMyClinicChatOptions = async ({ userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      ts.clinic_id,
      c.name AS clinic_name,
      a.dentist_id,
      d.full_name AS dentist_name,
      d.email AS dentist_email,
      d.phone AS dentist_phone,
      dp.specialization AS dentist_specialization,
      MAX(ts.slot_date) AS latest_slot_date,
      COALESCE(
        MIN(CASE WHEN ts.slot_date >= CURDATE() THEN ts.slot_date END),
        MAX(ts.slot_date)
      ) AS appointment_date,
      COALESCE(
        MIN(CASE WHEN ts.slot_date >= CURDATE() THEN ts.start_time END),
        MAX(ts.start_time)
      ) AS appointment_start_time,
      COALESCE(
        MIN(CASE WHEN ts.slot_date >= CURDATE() THEN ts.end_time END),
        MAX(ts.end_time)
      ) AS appointment_end_time,
      COALESCE(
        MIN(CASE WHEN ts.slot_date >= CURDATE() THEN a.status END),
        MAX(a.status)
      ) AS appointment_status,
      CASE
        WHEN MIN(CASE WHEN ts.slot_date >= CURDATE() THEN ts.slot_date END) IS NOT NULL
          THEN 'upcoming'
        ELSE 'latest'
      END AS appointment_context
    FROM appointments a
    JOIN time_slots ts ON ts.id = a.slot_id
    LEFT JOIN clinics c ON c.id = ts.clinic_id
    JOIN users d ON d.id = a.dentist_id
    LEFT JOIN dentists dp ON dp.user_id = a.dentist_id
    WHERE a.patient_id = :userId
      AND a.status <> 'cancelled'
      AND ts.clinic_id IS NOT NULL
      AND a.dentist_id IS NOT NULL
    GROUP BY ts.clinic_id, c.name, a.dentist_id, d.full_name, d.email, d.phone, dp.specialization
    ORDER BY latest_slot_date DESC, d.full_name ASC
    `,
    { replacements: { userId } }
  );

  return rows.map((row) => ({
    clinic_id: row.clinic_id ? Number(row.clinic_id) : null,
    clinic_name: row.clinic_name || "Your clinic",
    dentist_id: row.dentist_id ? Number(row.dentist_id) : null,
    dentist_name: row.dentist_name || "Your dentist",
    dentist_email: row.dentist_email || null,
    dentist_phone: row.dentist_phone || null,
    dentist_specialization: row.dentist_specialization || null,
    latest_slot_date: row.latest_slot_date || null,
    appointment_date: row.appointment_date || row.latest_slot_date || null,
    appointment_start_time: row.appointment_start_time || null,
    appointment_end_time: row.appointment_end_time || null,
    appointment_status: row.appointment_status || null,
    appointment_context: row.appointment_context || null,
  }));
};

const listMyClinicConversations = async ({ userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      cs.id,
      cs.clinic_id,
      cs.dentist_id,
      cs.created_at,
      cs.last_message_at,
      c.name AS clinic_name,
      d.full_name AS dentist_name,
      d.email AS dentist_email,
      d.phone AS dentist_phone,
      (
        SELECT m.body
        FROM messages m
        WHERE m.session_id = cs.id
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 1
      ) AS last_message_body,
      (
        SELECT m.created_at
        FROM messages m
        WHERE m.session_id = cs.id
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 1
      ) AS message_created_at
    FROM chat_sessions cs
    LEFT JOIN clinics c ON c.id = cs.clinic_id
    LEFT JOIN users d ON d.id = cs.dentist_id
    WHERE cs.type = 'patient_dentist'
      AND cs.patient_id = :userId
      AND cs.status = 'active'
      AND EXISTS (
        SELECT 1
        FROM appointments a
        JOIN time_slots ts ON ts.id = a.slot_id
        WHERE a.patient_id = :userId
          AND a.dentist_id = cs.dentist_id
          AND ts.clinic_id = cs.clinic_id
          AND a.status <> 'cancelled'
      )
    ORDER BY COALESCE(message_created_at, cs.last_message_at, cs.created_at) DESC, cs.id DESC
    `,
    { replacements: { userId } }
  );

  return rows.map(mapClinicConversationRow);
};

const getMyClinicConversation = async ({ userId }) => {
  const conversations = await listMyClinicConversations({ userId });
  return conversations[0] || null;
};

const getMyClinicConversationBySessionId = async ({ userId, sessionId }) => {
  const session = await assertOwnedClinicConversation({ userId, sessionId });

  const lastMessage = await Message.findOne({
    where: { session_id: session.id },
    order: [["created_at", "DESC"], ["id", "DESC"]],
  });

  return {
    id: Number(session.id),
    clinic_id: session.clinic_id ? Number(session.clinic_id) : null,
    dentist_id: session.dentist_id ? Number(session.dentist_id) : null,
    clinic_name: session.clinic?.name || "Your clinic",
    dentist_name: session.dentist?.full_name || "Your dentist",
    dentist_email: session.dentist?.email || null,
    dentist_phone: session.dentist?.phone || null,
    last_message_at: lastMessage?.created_at || session.last_message_at || session.created_at,
    last_message: parseMessageBodyText(lastMessage?.body || ""),
  };
};

const createOrGetMyClinicConversation = async ({ userId, clinicId, dentistId }) => {
  if (!clinicId || !dentistId) {
    throw new ApiError(400, "clinic_id and dentist_id are required");
  }

  await assertPatientCanMessageDentistAtClinic({
    userId,
    dentistId: Number(dentistId),
    clinicId: Number(clinicId),
  });

  const [session] = await ChatSession.findOrCreate({
    where: {
      type: "patient_dentist",
      patient_id: userId,
      dentist_id: Number(dentistId),
      clinic_id: Number(clinicId),
      status: "active",
    },
    defaults: {
      type: "patient_dentist",
      clinic_id: Number(clinicId),
      patient_id: userId,
      dentist_id: Number(dentistId),
      title: "Patient conversation",
      last_message_at: new Date(),
      status: "active",
    },
  });

  return getMyClinicConversationBySessionId({ userId, sessionId: Number(session.id) });
};

const listMyClinicMessagesBySession = async ({ userId, sessionId }) => {
  const conversation = await getMyClinicConversationBySessionId({ userId, sessionId });
  return listMessagesBySessionId({ sessionId: conversation.id });
};

const listMyClinicMessages = async ({ userId }) => {
  const conversation = await getMyClinicConversation({ userId });
  if (!conversation) {
    throw new ApiError(404, "Clinic conversation not found");
  }
  return listMyClinicMessagesBySession({ userId, sessionId: conversation.id });
};

const sendMyClinicMessageToSession = async ({ userId, sessionId, body }) => {
  if (!body || !String(body).trim()) {
    throw new ApiError(400, "body is required");
  }

  const conversation = await getMyClinicConversationBySessionId({ userId, sessionId });
  const message = await insertMessageRecord({
    channel: "patient_dentist",
    senderId: userId,
    receiverId: conversation.dentist_id,
    sessionId: conversation.id,
    payload: {
      type: "text",
      text: String(body).trim(),
    },
  });

  await ChatSession.update(
    { last_message_at: new Date() },
    { where: { id: conversation.id } }
  );

  if (conversation.dentist_id) {
    await createNotification({
      user_id: conversation.dentist_id,
      type: "new_message",
      title: "New patient message",
      body: "A patient sent a clinic message.",
      related_id: message.id,
      related_type: "message",
      action_url: `/dentist/messages`,
      priority: "medium",
    });
  }

  return message;
};

const sendMyClinicMessage = async ({ userId, body }) => {
  const conversation = await getMyClinicConversation({ userId });
  if (!conversation) {
    throw new ApiError(404, "Clinic conversation not found");
  }
  return sendMyClinicMessageToSession({ userId, sessionId: conversation.id, body });
};

const mapMedicationScheduleRow = (row) => ({
  id: Number(row.schedule_id),
  prescription_id: row.prescription_id ? Number(row.prescription_id) : null,
  prescription_item_id: row.prescription_item_id ? Number(row.prescription_item_id) : null,
  medicine_id: row.medicine_id ? Number(row.medicine_id) : null,
  name: row.name,
  description: row.description || row.instructions || "",
  dosage: row.dosage || "",
  instructions: row.instructions || "",
  days: String(row.days_of_week || "")
    .split(",")
    .filter((day) => day !== "")
    .map((day) => normalizeMedicationDay(day)?.index)
    .filter((day) => Number.isInteger(day)),
  start_date: toDateOnlyString(row.start_date),
  duration_days: Number(row.duration_days || 0),
  color: row.color || "#ff6f75",
  source: row.source,
  overrides: [],
});

const mapMedicationScheduleOverrideRow = (row) => ({
  id: Number(row.id),
  schedule_id: Number(row.schedule_id),
  occurrence_date: toDateOnlyString(row.occurrence_date),
  action: row.action,
  override_name: row.override_name || null,
  override_description: row.override_description || null,
  override_color: row.override_color || null,
});

const listMyMedicationSchedules = async ({ userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      ms.id AS schedule_id,
      pr.id AS prescription_id,
      pi.id AS prescription_item_id,
      mm.id AS medicine_id,
      mm.name,
      mm.description,
      pi.dosage,
      pi.instructions,
      ms.start_date,
      ms.duration_days,
      ms.days_of_week,
      ms.color,
      pr.source
    FROM prescriptions pr
    JOIN prescription_items pi ON pi.prescription_id = pr.id
    JOIN medicines_master mm ON mm.id = pi.medicine_id
    JOIN medication_schedules ms ON ms.prescription_item_id = pi.id
    WHERE pr.patient_id = :userId
    ORDER BY ms.start_date DESC, ms.id DESC
    `,
    { replacements: { userId } }
  );

  const schedules = rows.map(mapMedicationScheduleRow);
  if (schedules.length === 0) {
    return schedules;
  }

  const [overrideRows] = await sequelize.query(
    `
    SELECT
      id,
      schedule_id,
      occurrence_date,
      action,
      override_name,
      override_description,
      override_color
    FROM medication_schedule_occurrence_overrides
    WHERE schedule_id IN (:scheduleIds)
    ORDER BY occurrence_date ASC, id ASC
    `,
    { replacements: { scheduleIds: schedules.map((schedule) => schedule.id) } }
  );

  const overrideMap = new Map();
  for (const row of overrideRows) {
    const override = mapMedicationScheduleOverrideRow(row);
    const current = overrideMap.get(override.schedule_id) || [];
    current.push(override);
    overrideMap.set(override.schedule_id, current);
  }

  return schedules.map((schedule) => ({
    ...schedule,
    overrides: overrideMap.get(schedule.id) || [],
  }));
};

const createMyMedicationSchedule = async ({ userId, payload }) => {
  const name = String(payload.name || "").trim();
  if (!name) {
    throw new ApiError(400, "name is required");
  }

  const days = normalizeMedicationDays(payload.days);
  const durationDays = normalizeDurationDays(payload.duration_days);
  const startDate = String(payload.start_date || "").trim();
  assertScheduleHasAtLeastOneOccurrence({ startDate, durationDays, days });

  return sequelize.transaction(async (transaction) => {
    const medicine = await MedicineMaster.create(
      {
        name,
        description: payload.description || null,
        default_dosage: payload.dosage || null,
        created_by_admin: false,
        created_at: new Date(),
      },
      { transaction }
    );

    const prescription = await Prescription.create(
      {
        patient_id: userId,
        created_by: userId,
        source: "patient",
        title: name,
        description: payload.description || null,
        status: "approved",
        created_at: new Date(),
        version: 1,
      },
      { transaction }
    );

    const item = await PrescriptionItem.create(
      {
        prescription_id: prescription.id,
        medicine_id: medicine.id,
        dosage: payload.dosage || "",
        instructions: payload.description || "",
      },
      { transaction }
    );

    const schedule = await MedicationSchedule.create(
      {
        prescription_item_id: item.id,
        start_date: startDate,
        duration_days: durationDays,
        days_of_week: days.map((day) => day.code).join(","),
        color: payload.color || "#ff6f75",
      },
      { transaction }
    );

    return {
      id: Number(schedule.id),
      prescription_id: Number(prescription.id),
      prescription_item_id: Number(item.id),
      medicine_id: Number(medicine.id),
      name: medicine.name,
      description: medicine.description || "",
      dosage: item.dosage || "",
      instructions: item.instructions || "",
      days: days.map((day) => day.index),
      start_date: schedule.start_date,
      duration_days: Number(schedule.duration_days),
      color: schedule.color,
      source: "patient",
      overrides: [],
    };
  });
};

const getOwnedMedicationSchedule = async ({ userId, scheduleId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      ms.id,
      ms.start_date,
      ms.duration_days,
      ms.days_of_week,
      pr.source
    FROM medication_schedules ms
    JOIN prescription_items pi ON pi.id = ms.prescription_item_id
    JOIN prescriptions pr ON pr.id = pi.prescription_id
    WHERE ms.id = :scheduleId AND pr.patient_id = :userId
    LIMIT 1
    `,
    { replacements: { scheduleId, userId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Medication schedule not found");
  }

  const row = rows[0];
  return {
    id: Number(row.id),
    start_date: toDateOnlyString(row.start_date),
    duration_days: Number(row.duration_days || 0),
    days: normalizeMedicationDays(String(row.days_of_week || "").split(",").filter(Boolean)),
    source: row.source,
  };
};

const assertPatientEditableScheduleOccurrence = async ({ userId, scheduleId, occurrenceDate }) => {
  const schedule = await getOwnedMedicationSchedule({ userId, scheduleId });
  if (schedule.source !== "patient") {
    throw new ApiError(403, "Clinic-prescribed medicines cannot be changed by the patient");
  }

  const parsedOccurrenceDate = parseDateOnly(occurrenceDate);
  if (!parsedOccurrenceDate) {
    throw new ApiError(400, "occurrence_date must be a valid YYYY-MM-DD date");
  }
  const normalizedDate = formatDateOnly(parsedOccurrenceDate);

  if (
    !scheduleHasOccurrence({
      startDate: schedule.start_date,
      durationDays: schedule.duration_days,
      days: schedule.days,
      occurrenceDate: normalizedDate,
    })
  ) {
    throw new ApiError(400, "occurrence_date is not part of this medication schedule");
  }

  return { schedule, occurrenceDate: normalizedDate };
};

const deleteMyMedicationScheduleOccurrence = async ({ userId, scheduleId, occurrenceDate }) => {
  const checked = await assertPatientEditableScheduleOccurrence({ userId, scheduleId, occurrenceDate });

  await MedicationScheduleOccurrenceOverride.upsert({
    schedule_id: Number(scheduleId),
    occurrence_date: checked.occurrenceDate,
    action: "deleted",
    override_name: null,
    override_description: null,
    override_color: null,
    created_at: new Date(),
    updated_at: new Date(),
  });

  return {
    schedule_id: Number(scheduleId),
    occurrence_date: checked.occurrenceDate,
    action: "deleted",
  };
};

const editMyMedicationScheduleOccurrence = async ({ userId, scheduleId, occurrenceDate, payload }) => {
  const checked = await assertPatientEditableScheduleOccurrence({ userId, scheduleId, occurrenceDate });
  const overrideName = typeof payload.name === "undefined" ? null : String(payload.name || "").trim();
  const overrideDescription =
    typeof payload.description === "undefined" ? null : String(payload.description || "").trim();
  const overrideColor = typeof payload.color === "undefined" ? null : String(payload.color || "").trim();

  if (!overrideName && !overrideDescription && !overrideColor) {
    throw new ApiError(400, "At least one override field is required");
  }

  await MedicationScheduleOccurrenceOverride.upsert({
    schedule_id: Number(scheduleId),
    occurrence_date: checked.occurrenceDate,
    action: "edited",
    override_name: overrideName || null,
    override_description: overrideDescription || null,
    override_color: overrideColor || null,
    created_at: new Date(),
    updated_at: new Date(),
  });

  return {
    schedule_id: Number(scheduleId),
    occurrence_date: checked.occurrenceDate,
    action: "edited",
    override_name: overrideName || null,
    override_description: overrideDescription || null,
    override_color: overrideColor || null,
  };
};

const deleteMyMedicationSchedule = async ({ userId, scheduleId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      ms.id,
      pi.id AS item_id,
      pr.id AS prescription_id,
      pr.source
    FROM medication_schedules ms
    JOIN prescription_items pi ON pi.id = ms.prescription_item_id
    JOIN prescriptions pr ON pr.id = pi.prescription_id
    WHERE ms.id = :scheduleId AND pr.patient_id = :userId
    LIMIT 1
    `,
    { replacements: { scheduleId, userId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Medication schedule not found");
  }

  if (rows[0].source !== "patient") {
    throw new ApiError(403, "Clinic-prescribed medicines cannot be deleted by the patient");
  }

  await sequelize.transaction(async (transaction) => {
    await MedicationSchedule.destroy({ where: { id: scheduleId }, transaction });
    await PrescriptionItem.destroy({ where: { id: rows[0].item_id }, transaction });
    await Prescription.destroy({ where: { id: rows[0].prescription_id }, transaction });
  });

  return { id: Number(scheduleId), deleted: true };
};

const requestXrayReview = async ({ userId, xrayId, dentistId, note = null }) => {
  if (!dentistId) {
    throw new ApiError(400, "dentist_id is required");
  }

  return sequelize.transaction(async (transaction) => {
    const [xrayRows] = await sequelize.query(
      `
      SELECT id
      FROM xrays
      WHERE id = :xrayId AND patient_id = :userId
      LIMIT 1
      `,
      {
        replacements: { xrayId, userId },
        transaction,
      }
    );

    if (xrayRows.length === 0) {
      throw new ApiError(404, "X-ray not found or access denied");
    }

    const [eligibleRows] = await sequelize.query(
      `
      SELECT a.dentist_id
      FROM appointments a
      JOIN time_slots ts ON ts.id = a.slot_id
      JOIN dentists d ON d.user_id = a.dentist_id
      JOIN users dentist ON dentist.id = a.dentist_id
      WHERE a.patient_id = :userId
        AND a.dentist_id = :dentistId
        AND a.status <> 'cancelled'
        AND dentist.is_active = 1
      LIMIT 1
      `,
      {
        replacements: { userId, dentistId },
        transaction,
      }
    );

    if (eligibleRows.length === 0) {
      throw new ApiError(403, "No eligible dentist found for this review request");
    }

    const [existingRows] = await sequelize.query(
      `
      SELECT id, status
      FROM dentist_reviews
      WHERE xray_id = :xrayId AND dentist_id = :dentistId
      ORDER BY id DESC
      LIMIT 1
      `,
      {
        replacements: { xrayId, dentistId },
        transaction,
      }
    );

    const notes = note || "Patient requested doctor review.";

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      if (existing.status === "pending") {
        return {
          state: "already_requested",
          review_id: Number(existing.id),
          xray_id: Number(xrayId),
          dentist_id: Number(dentistId),
          status: "pending",
        };
      }

      await sequelize.query(
        `
        UPDATE dentist_reviews
        SET notes = :notes, status = 'pending'
        WHERE id = :reviewId
        `,
        {
          replacements: { reviewId: existing.id, notes },
          transaction,
        }
      );

      return {
        state: "requested",
        review_id: Number(existing.id),
        xray_id: Number(xrayId),
        dentist_id: Number(dentistId),
        status: "pending",
      };
    }

    const [result] = await sequelize.query(
      `
      INSERT INTO dentist_reviews (
        xray_id,
        dentist_id,
        notes,
        status
      )
      VALUES (
        :xrayId,
        :dentistId,
        :notes,
        'pending'
      )
      `,
      {
        replacements: { xrayId, dentistId, notes },
        transaction,
      }
    );

    const reviewId = typeof result === "number" ? result : result?.insertId;

    return {
      state: "requested",
      review_id: Number(reviewId),
      xray_id: Number(xrayId),
      dentist_id: Number(dentistId),
      status: "pending",
    };
  });
};

const getMyXrayReviewRequest = async ({ userId, xrayId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      x.id AS xray_id,
      dr.id AS review_id,
      dr.status,
      dr.notes,
      dentist.full_name AS dentist_name
    FROM xrays x
    LEFT JOIN dentist_reviews dr
      ON dr.id = (
        SELECT dr2.id
        FROM dentist_reviews dr2
        WHERE dr2.xray_id = x.id
        ORDER BY dr2.id DESC
        LIMIT 1
      )
    LEFT JOIN users dentist ON dentist.id = dr.dentist_id
    WHERE x.id = :xrayId
      AND x.patient_id = :userId
    LIMIT 1
    `,
    { replacements: { userId, xrayId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "X-ray not found or access denied");
  }

  const row = rows[0];
  const status = row.status || "not_requested";

  return {
    review_id: row.review_id ? Number(row.review_id) : null,
    xray_id: Number(row.xray_id),
    status,
    notes: status === "pending" ? null : row.notes || null,
    dentist_name: row.dentist_name || null,
  };
};

const normalizeRatingPayload = ({ targetId, targetName, rating, comment }) => {
  const normalizedTargetId = Number(targetId);
  if (!Number.isSafeInteger(normalizedTargetId) || normalizedTargetId <= 0) {
    throw new ApiError(400, `${targetName} id must be a positive integer`);
  }

  const normalizedRating = Number(rating);
  if (!Number.isInteger(normalizedRating) || normalizedRating < 1 || normalizedRating > 5) {
    throw new ApiError(400, "rating must be an integer from 1 to 5");
  }

  if (typeof comment !== "undefined" && comment !== null && typeof comment !== "string") {
    throw new ApiError(400, "comment must be a string or null");
  }

  return {
    targetId: normalizedTargetId,
    rating: normalizedRating,
    comment: typeof comment === "string" ? comment.trim() || null : null,
  };
};

const hasCompletedDoctorAppointment = async ({ userId, dentistId }) => {
  const [rows] = await sequelize.query(
    `SELECT a.id
       FROM appointments a
      WHERE a.patient_id = :userId
        AND a.dentist_id = :dentistId
        AND a.status = 'completed'
      LIMIT 1`,
    { replacements: { userId, dentistId } }
  );
  return rows.length > 0;
};

const hasCompletedClinicAppointment = async ({ userId, clinicId }) => {
  const [rows] = await sequelize.query(
    `SELECT a.id
       FROM appointments a
       JOIN time_slots ts ON ts.id = a.slot_id
      WHERE a.patient_id = :userId
        AND ts.clinic_id = :clinicId
        AND a.status = 'completed'
      LIMIT 1`,
    { replacements: { userId, clinicId } }
  );
  return rows.length > 0;
};

const saveRating = async ({ Model, where, values }) => {
  const [record, created] = await Model.findOrCreate({
    where,
    defaults: { ...where, ...values, created_at: new Date(), updated_at: new Date() },
  });

  if (!created) {
    await record.update({ ...values, updated_at: new Date() });
  }

  return {
    id: Number(record.id),
    ...Object.fromEntries(Object.entries(where).map(([key, value]) => [key, Number(value)])),
    rating: Number(values.rating),
    comment: values.comment,
    state: created ? "created" : "updated",
  };
};

const putMyDoctorRating = async ({ userId, dentistId, rating, comment }) => {
  const normalized = normalizeRatingPayload({
    targetId: dentistId,
    targetName: "dentist",
    rating,
    comment,
  });

  if (!(await hasCompletedDoctorAppointment({ userId, dentistId: normalized.targetId }))) {
    throw new ApiError(403, "A completed appointment with this doctor is required to rate them");
  }

  return saveRating({
    Model: DoctorRating,
    where: { patient_id: userId, dentist_id: normalized.targetId },
    values: { rating: normalized.rating, comment: normalized.comment },
  });
};

const putMyClinicRating = async ({ userId, clinicId, rating, comment }) => {
  const normalized = normalizeRatingPayload({
    targetId: clinicId,
    targetName: "clinic",
    rating,
    comment,
  });

  if (!(await hasCompletedClinicAppointment({ userId, clinicId: normalized.targetId }))) {
    throw new ApiError(403, "A completed appointment at this clinic is required to rate it");
  }

  return saveRating({
    Model: ClinicRating,
    where: { patient_id: userId, clinic_id: normalized.targetId },
    values: { rating: normalized.rating, comment: normalized.comment },
  });
};

module.exports = {
  listPatients,
  getPatientByUserId,
  assignPatientClinic,
  acceptClinicInvite,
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
};
