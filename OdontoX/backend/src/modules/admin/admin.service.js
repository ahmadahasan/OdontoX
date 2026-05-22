const { Op } = require("sequelize");
const crypto = require("crypto");
const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const { normalizeLocationFields } = require("../../utils/location");
const { hashPassword } = require("../../utils/hash");
const { getFrontendBaseUrl, sendDentistInvitationEmail } = require("../../services/email.service");
const { emptyAggregate, getDoctorRatingAggregates } = require("../../services/rating-aggregates.service");
const {
  Appointment,
  Clinic,
  Dentist,
  Patient,
  Role,
  Schedule,
  TimeSlot,
  User,
  UserPrivacy,
  sequelize: modelSequelize,
} = require("../../models");
const {
  listSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  updateAppointmentStatus,
} = require("../appointments/appointment.service");
const {
  listActivityLogs,
  getActivityLogById,
} = require("../activity-logs/activity-log.service");
const {
  listMessageReports,
  getMessageReportById,
  updateMessageReport,
} = require("../message-reports/message-report.service");
const {
  listFeedbackForAdmin,
  getAdminFeedbackFile,
} = require("../doctor-ai/doctor-ai.service");
const {
  listCustomerCareFeedbackForAdmin,
} = require("../support/customer-care-feedback.service");

const toNumber = (value) => (value === null || typeof value === "undefined" ? null : Number(value));

const DAY_CODES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MYSQL_DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const parseDateOnly = (value, fieldName) => {
  const raw = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new ApiError(400, `${fieldName} must be YYYY-MM-DD`);
  }
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(`${raw}T00:00:00`);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() + 1 !== month ||
    date.getDate() !== day
  ) {
    throw new ApiError(400, `${fieldName} must be a valid date`);
  }
  return raw;
};

const todayDateOnly = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const addDays = (dateOnly, days) => {
  const date = new Date(`${dateOnly}T00:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const diffDaysInclusive = (from, to) => {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  return Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
};

const dayCodeForDate = (dateOnly) => {
  const date = new Date(`${dateOnly}T00:00:00`);
  return DAY_CODES[date.getDay()];
};

const timeToMinutes = (value) => {
  if (typeof value !== "string" && !value?.toString) return null;
  const raw = String(value).trim();
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(raw);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
};

const minutesToTime = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;

const normalizeTimeKey = (value) => String(value || "").slice(0, 5);

const buildScheduleWindows = (schedule) => {
  const start = timeToMinutes(schedule.start_time);
  const end = timeToMinutes(schedule.end_time);
  const slotDuration = Number(schedule.slot_duration || 0);
  if (start === null || end === null || end <= start || slotDuration < 5) {
    return [];
  }

  const breakStart = schedule.break_start_time ? timeToMinutes(schedule.break_start_time) : null;
  const breakEnd = schedule.break_end_time ? timeToMinutes(schedule.break_end_time) : null;
  const hasExplicitBreak = breakStart !== null && breakEnd !== null && breakEnd > breakStart;
  const legacyBreakDuration = hasExplicitBreak ? 0 : Math.max(0, Number(schedule.break_duration || 0));

  const windows = [];
  let cursor = start;
  while (cursor + slotDuration <= end) {
    const next = cursor + slotDuration;
    const overlapsBreak = hasExplicitBreak && cursor < breakEnd && next > breakStart;
    if (!overlapsBreak) {
      windows.push({
        start_time: minutesToTime(cursor),
        end_time: minutesToTime(next),
      });
    }
    cursor = next + legacyBreakDuration;
  }
  return windows;
};

const makeInviteToken = () => crypto.randomBytes(32).toString("hex");
const hashInviteToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const buildDentistInviteUrl = (token) =>
  `${getFrontendBaseUrl()}/admin/onboarding/doctor?token=${encodeURIComponent(token)}`;

const getRole = async (name, transaction) => {
  const role = await Role.findOne({ where: { name }, transaction });
  if (!role) {
    throw new ApiError(400, "Invalid role");
  }
  return role;
};

const mapUser = (user) => ({
  id: Number(user.id),
  role: user.role?.name || null,
  role_id: Number(user.role_id),
  full_name: user.full_name,
  email: user.email,
  phone: user.phone,
  is_active: Boolean(user.is_active),
  created_at: user.created_at,
  updated_at: user.updated_at,
  dentist_profile: user.dentist_profile
    ? {
        user_id: Number(user.dentist_profile.user_id),
        clinic_id: toNumber(user.dentist_profile.clinic_id),
        license_number: user.dentist_profile.license_number,
        specialization: user.dentist_profile.specialization,
        bio: user.dentist_profile.bio,
        linkedin_url: user.dentist_profile.linkedin_url,
        facebook_url: user.dentist_profile.facebook_url,
        instagram_url: user.dentist_profile.instagram_url,
        address_label: user.dentist_profile.address_label || null,
        latitude: toNumber(user.dentist_profile.latitude),
        longitude: toNumber(user.dentist_profile.longitude),
        google_place_id: user.dentist_profile.google_place_id || null,
        invitation_sent_at: user.dentist_profile.invitation_sent_at,
        onboarding_completed_at: user.dentist_profile.onboarding_completed_at,
      }
    : null,
  patient_profile: user.patient_profile
    ? {
        user_id: Number(user.patient_profile.user_id),
        clinic_id: toNumber(user.patient_profile.clinic_id),
        assigned_at: user.patient_profile.assigned_at,
      }
    : null,
});

const addUserDentistRatingAggregates = async (users) => {
  const aggregates = await getDoctorRatingAggregates(
    users.map((user) => user.dentist_profile?.user_id).filter(Boolean)
  );
  return users.map((user) => {
    if (!user.dentist_profile) {
      return user;
    }
    return {
      ...user,
      dentist_profile: {
        ...user.dentist_profile,
        ...(aggregates.get(Number(user.dentist_profile.user_id)) || emptyAggregate()),
      },
    };
  });
};

const userIncludes = [
  { model: Role, as: "role" },
  { model: Dentist, as: "dentist_profile", required: false },
  { model: Patient, as: "patient_profile", required: false },
];

const getDashboard = async () => {
  const [
    users,
    clinics,
    appointmentsToday,
    pendingReviews,
    aiRuns,
    openReports,
  ] = await Promise.all([
    sequelize.query(
      `
      SELECT r.name, COUNT(u.id) AS count
      FROM roles r
      LEFT JOIN users u ON u.role_id = r.id
      GROUP BY r.name
      `
    ),
    sequelize.query("SELECT COUNT(*) AS count FROM clinics"),
    sequelize.query(
      `
      SELECT COUNT(*) AS count
      FROM appointments a
      JOIN time_slots ts ON ts.id = a.slot_id
      WHERE ts.slot_date = CURDATE()
      `
    ),
    sequelize.query(
      `
      SELECT COUNT(*) AS count
      FROM dentist_reviews
      WHERE status = 'pending'
      `
    ),
    sequelize.query(
      `
      SELECT
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
        SUM(CASE WHEN status = 'completed' AND DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS completed_today
      FROM ai_runs
      `
    ),
    sequelize.query("SELECT COUNT(*) AS count FROM message_reports"),
  ]);

  const roleCounts = { patients: 0, dentists: 0, admins: 0 };
  for (const row of users[0]) {
    if (row.name === "patient") roleCounts.patients = Number(row.count);
    if (row.name === "dentist") roleCounts.dentists = Number(row.count);
    if (row.name === "admin") roleCounts.admins = Number(row.count);
  }

  return {
    users: roleCounts,
    clinics: Number(clinics[0][0]?.count || 0),
    appointments_today: Number(appointmentsToday[0][0]?.count || 0),
    pending_reviews: Number(pendingReviews[0][0]?.count || 0),
    ai_runs: {
      pending: Number(aiRuns[0][0]?.pending || 0),
      failed: Number(aiRuns[0][0]?.failed || 0),
      completed_today: Number(aiRuns[0][0]?.completed_today || 0),
    },
    open_message_reports: Number(openReports[0][0]?.count || 0),
  };
};

const listUsers = async (query = {}) => {
  const where = {};
  const include = [...userIncludes];

  if (query.role) {
    include[0] = { model: Role, as: "role", where: { name: query.role } };
  }
  if (query.is_active !== undefined) {
    where.is_active = query.is_active === "true" || query.is_active === true;
  }
  if (query.q) {
    where[Op.or] = [
      { full_name: { [Op.like]: `%${query.q}%` } },
      { email: { [Op.like]: `%${query.q}%` } },
      { phone: { [Op.like]: `%${query.q}%` } },
    ];
  }

  const users = await User.findAll({
    where,
    include,
    order: [["created_at", "DESC"], ["id", "DESC"]],
    limit: query.limit ? Number(query.limit) : undefined,
    offset: query.offset ? Number(query.offset) : undefined,
  });

  let mapped = users.map(mapUser);
  if (query.clinic_id) {
    const clinicId = Number(query.clinic_id);
    mapped = mapped.filter(
      (user) =>
        user.dentist_profile?.clinic_id === clinicId ||
        user.patient_profile?.clinic_id === clinicId
    );
  }
  return addUserDentistRatingAggregates(mapped);
};

const getUser = async (userId) => {
  const user = await User.findByPk(userId, { include: userIncludes });
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return (await addUserDentistRatingAggregates([mapUser(user)]))[0];
};

const createUser = async (payload) =>
  modelSequelize.transaction(async (transaction) => {
    const role = await getRole(payload.role, transaction);
    const existingEmail = await User.findOne({ where: { email: payload.email }, transaction });
    if (existingEmail) {
      throw new ApiError(400, "Email already exists");
    }

    if (payload.phone) {
      const existingPhone = await User.findOne({ where: { phone: payload.phone }, transaction });
      if (existingPhone) {
        throw new ApiError(400, "Phone already exists");
      }
    }

    const generatedInviteToken = payload.role === "dentist" && !payload.password ? makeInviteToken() : null;

    const user = await User.create(
      {
        role_id: role.id,
        full_name: payload.full_name,
        email: payload.email,
        phone: payload.phone || null,
        password_hash: payload.password ? await hashPassword(payload.password) : null,
        is_active: payload.is_active !== false,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction }
    );

    await UserPrivacy.create(
      {
        user_id: user.id,
        share_data_with_dentists: true,
        share_data_for_research: false,
        updated_at: new Date(),
      },
      { transaction }
    );

    if (payload.role === "dentist") {
      const location = payload.clinic_id
        ? { address_label: null, latitude: null, longitude: null, google_place_id: null }
        : normalizeLocationFields(payload);
      await Dentist.create(
        {
          user_id: user.id,
          clinic_id: payload.clinic_id || null,
          license_number: payload.license_number,
          specialization: payload.specialization || null,
          bio: payload.bio || null,
          linkedin_url: payload.linkedin_url || null,
          facebook_url: payload.facebook_url || null,
          instagram_url: payload.instagram_url || null,
          ...location,
          invitation_token_hash: generatedInviteToken ? hashInviteToken(generatedInviteToken) : null,
          invitation_sent_at: generatedInviteToken ? new Date() : null,
          onboarding_completed_at: payload.phone && payload.password ? new Date() : null,
        },
        { transaction }
      );
    }

    if (payload.role === "patient") {
      await Patient.create(
        {
          user_id: user.id,
          clinic_id: payload.clinic_id || null,
          assigned_at: payload.clinic_id ? new Date() : null,
          assigned_by: payload.assigned_by || null,
        },
        { transaction }
      );
    }

    const createdUser = mapUser(
      await User.findByPk(user.id, {
        include: userIncludes,
        transaction,
      })
    );

    if (generatedInviteToken) {
      const clinic = payload.clinic_id
        ? await Clinic.findByPk(payload.clinic_id, { transaction })
        : null;
      const inviteUrl = buildDentistInviteUrl(generatedInviteToken);
      const emailResult = await sendDentistInvitationEmail({
        to: payload.email,
        fullName: payload.full_name,
        clinicName: clinic?.name || payload.clinic_name || "your clinic",
        inviteUrl,
      });

      return {
        ...createdUser,
        invitation: {
          invite_url: inviteUrl,
          email_delivered: emailResult.delivered,
          outbox_path: emailResult.outbox_path,
        },
      };
    }

    return createdUser;
  });

const updateUser = async ({ userId, payload }) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  await user.update({
    full_name: payload.full_name ?? user.full_name,
    email: payload.email ?? user.email,
    phone: payload.phone ?? user.phone,
    updated_at: new Date(),
  });

  return getUser(userId);
};

const updateUserStatus = async ({ userId, is_active }) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  await user.update({ is_active, updated_at: new Date() });
  return getUser(userId);
};

const listDentists = async (query = {}) => {
  const where = {};
  if (query.clinic_id) where.clinic_id = query.clinic_id;

  const dentists = await Dentist.findAll({
    where,
    include: [{ model: User, as: "user" }],
    order: [[{ model: User, as: "user" }, "full_name", "ASC"]],
  });

  return dentists.map((dentist) => ({
    user_id: Number(dentist.user_id),
    clinic_id: toNumber(dentist.clinic_id),
    license_number: dentist.license_number,
    specialization: dentist.specialization,
    bio: dentist.bio,
    linkedin_url: dentist.linkedin_url,
    facebook_url: dentist.facebook_url,
    instagram_url: dentist.instagram_url,
    address_label: dentist.address_label || null,
    latitude: toNumber(dentist.latitude),
    longitude: toNumber(dentist.longitude),
    google_place_id: dentist.google_place_id || null,
    invitation_sent_at: dentist.invitation_sent_at,
    onboarding_completed_at: dentist.onboarding_completed_at,
    full_name: dentist.user?.full_name || null,
    email: dentist.user?.email || null,
    phone: dentist.user?.phone || null,
  }));
};

const getDentist = async (dentistId) => {
  const rows = await listDentists();
  const dentist = rows.find((row) => Number(row.user_id) === Number(dentistId));
  if (!dentist) {
    throw new ApiError(404, "Dentist not found");
  }
  return dentist;
};

const updateDentist = async ({ dentistId, payload }) => {
  const dentist = await Dentist.findByPk(dentistId);
  if (!dentist) {
    throw new ApiError(404, "Dentist not found");
  }
  const nextClinicId = Object.prototype.hasOwnProperty.call(payload, "clinic_id")
    ? payload.clinic_id
    : dentist.clinic_id;
  const location = nextClinicId
    ? { address_label: null, latitude: null, longitude: null, google_place_id: null }
    : normalizeLocationFields(payload);
  await dentist.update({
    clinic_id: nextClinicId,
    license_number: payload.license_number ?? dentist.license_number,
    specialization: payload.specialization ?? dentist.specialization,
    bio: payload.bio ?? dentist.bio,
    linkedin_url: payload.linkedin_url ?? dentist.linkedin_url,
    facebook_url: payload.facebook_url ?? dentist.facebook_url,
    instagram_url: payload.instagram_url ?? dentist.instagram_url,
    ...location,
  });
  return getDentist(dentistId);
};

const assignDentistClinic = ({ dentistId, clinicId }) =>
  updateDentist({ dentistId, payload: { clinic_id: clinicId } });

const listPatients = async (query = {}) => {
  const where = {};
  if (query.clinic_id) where.clinic_id = query.clinic_id;
  const patients = await Patient.findAll({
    where,
    include: [{ model: User, as: "user" }],
    order: [[{ model: User, as: "user" }, "full_name", "ASC"]],
  });

  return patients.map((patient) => ({
    user_id: Number(patient.user_id),
    clinic_id: toNumber(patient.clinic_id),
    assigned_at: patient.assigned_at,
    assigned_by: toNumber(patient.assigned_by),
    full_name: patient.user?.full_name || null,
    email: patient.user?.email || null,
    phone: patient.user?.phone || null,
  }));
};

const getPatient = async (patientId) => {
  const patient = await Patient.findByPk(patientId, {
    include: [{ model: User, as: "user" }],
  });
  if (!patient) {
    throw new ApiError(404, "Patient not found");
  }
  return {
    user_id: Number(patient.user_id),
    clinic_id: toNumber(patient.clinic_id),
    assigned_at: patient.assigned_at,
    assigned_by: toNumber(patient.assigned_by),
    full_name: patient.user?.full_name || null,
    email: patient.user?.email || null,
    phone: patient.user?.phone || null,
  };
};

const assignPatientClinic = async ({ patientId, clinicId, adminId }) => {
  const patient = await Patient.findByPk(patientId);
  if (!patient) {
    throw new ApiError(404, "Patient not found");
  }
  await patient.update({
    clinic_id: clinicId,
    assigned_at: new Date(),
    assigned_by: adminId,
  });
  return getPatient(patientId);
};

const listAppointments = async (query = {}) => {
  const replacements = {};
  const filters = [];

  for (const [field, replacement] of [
    ["clinic_id", "clinicId"],
    ["dentist_id", "dentistId"],
    ["patient_id", "patientId"],
    ["status", "status"],
  ]) {
    if (query[field]) {
      filters.push(field === "clinic_id" ? "ts.clinic_id = :clinicId" : `a.${field} = :${replacement}`);
      replacements[replacement] = query[field];
    }
  }
  if (query.date_from) {
    filters.push("ts.slot_date >= :dateFrom");
    replacements.dateFrom = query.date_from;
  }
  if (query.date_to) {
    filters.push("ts.slot_date <= :dateTo");
    replacements.dateTo = query.date_to;
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows] = await sequelize.query(
    `
    SELECT
      a.id,
      a.slot_id,
      a.patient_id,
      a.dentist_id,
      a.status,
      a.created_at,
      ts.clinic_id,
      ts.slot_date,
      ts.start_time,
      ts.end_time,
      patient.full_name AS patient_name,
      dentist.full_name AS dentist_name
    FROM appointments a
    LEFT JOIN time_slots ts ON ts.id = a.slot_id
    LEFT JOIN users patient ON patient.id = a.patient_id
    LEFT JOIN users dentist ON dentist.id = a.dentist_id
    ${where}
    ORDER BY ts.slot_date DESC, ts.start_time DESC, a.id DESC
    `,
    { replacements }
  );
  return rows;
};

const listAdminSchedules = (query = {}) => listSchedules(query);
const createAdminSchedule = (payload) => createSchedule(payload);
const updateAdminSchedule = ({ scheduleId, payload }) =>
  updateSchedule({ scheduleId, values: payload });
const deleteAdminSchedule = (scheduleId) => deleteSchedule(scheduleId);

const buildDoctorSlotGenerationPlan = async ({ dentistId, dateFrom, dateTo }) => {
  const from = parseDateOnly(dateFrom, "date_from");
  const to = parseDateOnly(dateTo, "date_to");
  if (to < from) {
    throw new ApiError(400, "date_to must be on or after date_from");
  }
  if (from < todayDateOnly()) {
    throw new ApiError(400, "Slot generation date range cannot start in the past");
  }
  if (diffDaysInclusive(from, to) > 370) {
    throw new ApiError(400, "Slot generation date range cannot exceed 370 days");
  }

  const dentist = await Dentist.findByPk(dentistId, {
    include: [{ model: User, as: "user" }],
  });
  if (!dentist) {
    throw new ApiError(404, "Dentist not found");
  }
  if (!dentist.clinic_id) {
    throw new ApiError(400, "Dentist must be assigned to a clinic before generating slots");
  }

  const schedules = await Schedule.findAll({
    where: { dentist_id: dentistId },
    order: [["created_at", "ASC"], ["id", "ASC"]],
  });

  const schedulesByDay = new Map();
  for (const schedule of schedules) {
    const day = String(schedule.day_of_week || "").toLowerCase();
    const current = schedulesByDay.get(day) || [];
    current.push(schedule);
    schedulesByDay.set(day, current);
  }

  const duplicateScheduleWarnings = MYSQL_DAY_ORDER
    .map((day) => {
      const dayRows = schedulesByDay.get(day) || [];
      return dayRows.length > 1
        ? {
            day_of_week: day,
            count: dayRows.length,
            schedule_ids: dayRows.map((schedule) => Number(schedule.id)),
          }
        : null;
    })
    .filter(Boolean);

  const existingSlots = await TimeSlot.findAll({
    where: {
      dentist_id: dentistId,
      slot_date: { [Op.between]: [from, to] },
    },
    order: [["slot_date", "ASC"], ["start_time", "ASC"], ["id", "ASC"]],
  });

  const existingByInterval = new Map();
  for (const slot of existingSlots) {
    const key = [
      String(slot.slot_date).slice(0, 10),
      normalizeTimeKey(slot.start_time),
      normalizeTimeKey(slot.end_time),
    ].join("|");
    const current = existingByInterval.get(key) || [];
    current.push(slot);
    existingByInterval.set(key, current);
  }

  const candidateSlots = [];
  let workingDatesCount = 0;
  let skippedOffDayCount = 0;
  let skippedDuplicateCount = 0;
  let skippedBookedBlockedConflicts = 0;
  const skippedDetails = [];

  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) {
    const dayCode = dayCodeForDate(cursor);
    const daySchedules = schedulesByDay.get(dayCode) || [];
    if (daySchedules.length === 0) {
      skippedOffDayCount += 1;
      continue;
    }

    workingDatesCount += 1;
    const schedule = daySchedules[0];
    for (const window of buildScheduleWindows(schedule)) {
      const key = [
        cursor,
        normalizeTimeKey(window.start_time),
        normalizeTimeKey(window.end_time),
      ].join("|");
      const existing = existingByInterval.get(key) || [];
      if (existing.length > 0) {
        const hasBookedOrBlocked = existing.some((slot) =>
          ["booked", "blocked"].includes(String(slot.status || "").toLowerCase())
        );
        if (hasBookedOrBlocked) {
          skippedBookedBlockedConflicts += 1;
        } else {
          skippedDuplicateCount += 1;
        }
        skippedDetails.push({
          slot_date: cursor,
          start_time: window.start_time,
          end_time: window.end_time,
          reason: hasBookedOrBlocked ? "booked_or_blocked_conflict" : "duplicate_existing_slot",
        });
        continue;
      }

      candidateSlots.push({
        clinic_id: Number(dentist.clinic_id),
        dentist_id: Number(dentistId),
        slot_date: cursor,
        start_time: window.start_time,
        end_time: window.end_time,
        status: "available",
        patient_id: null,
        note: null,
        created_at: new Date(),
        version: 1,
        type: "appointment",
      });
    }
  }

  return {
    dentist: {
      user_id: Number(dentist.user_id),
      full_name: dentist.user?.full_name || null,
      clinic_id: Number(dentist.clinic_id),
    },
    date_from: from,
    date_to: to,
    generated_slot_count: candidateSlots.length,
    working_dates_count: workingDatesCount,
    skipped_off_day_count: skippedOffDayCount,
    skipped_duplicate_count: skippedDuplicateCount,
    skipped_booked_blocked_conflicts: skippedBookedBlockedConflicts,
    duplicate_schedule_warnings: duplicateScheduleWarnings,
    skipped_details: skippedDetails.slice(0, 100),
    candidateSlots,
  };
};

const previewDoctorSlotGeneration = async ({ dentistId, dateFrom, dateTo }) => {
  const plan = await buildDoctorSlotGenerationPlan({ dentistId, dateFrom, dateTo });
  const { candidateSlots, ...response } = plan;
  return response;
};

const generateDoctorSlots = async ({ dentistId, dateFrom, dateTo }) => {
  const plan = await buildDoctorSlotGenerationPlan({ dentistId, dateFrom, dateTo });
  if (plan.duplicate_schedule_warnings.length > 0) {
    throw new ApiError(400, "Duplicate weekly schedule rows must be resolved before generating slots");
  }

  let insertedSlotCount = 0;
  if (plan.candidateSlots.length > 0) {
    await modelSequelize.transaction(async (transaction) => {
      const inserted = await TimeSlot.bulkCreate(plan.candidateSlots, { transaction });
      insertedSlotCount = inserted.length;
    });
  }

  const { candidateSlots, ...response } = plan;
  return {
    ...response,
    inserted_slot_count: insertedSlotCount,
  };
};

const listXrays = async (query = {}) => {
  const replacements = {};
  const filters = [];
  if (query.patient_id) {
    filters.push("x.patient_id = :patientId");
    replacements.patientId = query.patient_id;
  }
  if (query.uploaded_by) {
    filters.push("x.uploaded_by = :uploadedBy");
    replacements.uploadedBy = query.uploaded_by;
  }
  if (query.clinic_id) {
    filters.push("p.clinic_id = :clinicId");
    replacements.clinicId = query.clinic_id;
  }
  if (query.date_from) {
    filters.push("x.created_at >= :dateFrom");
    replacements.dateFrom = query.date_from;
  }
  if (query.date_to) {
    filters.push("x.created_at <= :dateTo");
    replacements.dateTo = query.date_to;
  }
  if (query.has_ai_result === "true") {
    filters.push("EXISTS (SELECT 1 FROM ai_runs ar WHERE ar.xray_id = x.id)");
  }
  if (query.has_ai_result === "false") {
    filters.push("NOT EXISTS (SELECT 1 FROM ai_runs ar WHERE ar.xray_id = x.id)");
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows] = await sequelize.query(
    `
    SELECT
      x.id,
      x.patient_id,
      x.uploaded_by,
      x.original_filename,
      x.storage_path,
      x.created_at,
      x.file_size,
      x.mime_type,
      patient.full_name AS patient_name,
      uploader.full_name AS uploaded_by_name,
      p.clinic_id,
      ar.id AS latest_ai_run_id,
      ar.status AS latest_ai_status,
      dr.status AS latest_review_status
    FROM xrays x
    LEFT JOIN patients p ON p.user_id = x.patient_id
    LEFT JOIN users patient ON patient.id = x.patient_id
    LEFT JOIN users uploader ON uploader.id = x.uploaded_by
    LEFT JOIN ai_runs ar ON ar.id = (
      SELECT ar2.id FROM ai_runs ar2
      WHERE ar2.xray_id = x.id
      ORDER BY ar2.created_at DESC, ar2.id DESC
      LIMIT 1
    )
    LEFT JOIN dentist_reviews dr ON dr.id = (
      SELECT dr2.id FROM dentist_reviews dr2
      WHERE dr2.xray_id = x.id
      ORDER BY dr2.id DESC
      LIMIT 1
    )
    ${where}
    ORDER BY x.created_at DESC, x.id DESC
    `,
    { replacements }
  );
  return rows;
};

const listAiRuns = async (query = {}) => {
  const replacements = {};
  const filters = [];
  if (query.status) {
    filters.push("ar.status = :status");
    replacements.status = query.status;
  }
  if (query.xray_id) {
    filters.push("ar.xray_id = :xrayId");
    replacements.xrayId = query.xray_id;
  }
  if (query.model_version) {
    filters.push("ar.model_version = :modelVersion");
    replacements.modelVersion = query.model_version;
  }
  if (query.date_from) {
    filters.push("ar.created_at >= :dateFrom");
    replacements.dateFrom = query.date_from;
  }
  if (query.date_to) {
    filters.push("ar.created_at <= :dateTo");
    replacements.dateTo = query.date_to;
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows] = await sequelize.query(
    `
    SELECT ar.*, x.patient_id, patient.full_name AS patient_name
    FROM ai_runs ar
    LEFT JOIN xrays x ON x.id = ar.xray_id
    LEFT JOIN users patient ON patient.id = x.patient_id
    ${where}
    ORDER BY ar.created_at DESC, ar.id DESC
    `,
    { replacements }
  );
  return rows;
};

const getAiRun = async (runId) => {
  const [runs] = await sequelize.query(
    `
    SELECT ar.*, x.patient_id, x.original_filename
    FROM ai_runs ar
    LEFT JOIN xrays x ON x.id = ar.xray_id
    WHERE ar.id = :runId
    LIMIT 1
    `,
    { replacements: { runId } }
  );
  if (runs.length === 0) {
    throw new ApiError(404, "AI run not found");
  }
  const [detections] = await sequelize.query(
    "SELECT * FROM detections WHERE run_id = :runId ORDER BY confidence DESC",
    { replacements: { runId } }
  );
  const [feedback] = await sequelize.query(
    "SELECT * FROM ai_feedback WHERE run_id = :runId ORDER BY id DESC",
    { replacements: { runId } }
  );
  return { ...runs[0], detections, feedback };
};

const listReports = async (query = {}) => {
  const replacements = {};
  const filters = [];
  if (query.patient_id) {
    filters.push("x.patient_id = :patientId");
    replacements.patientId = query.patient_id;
  }
  if (query.generated_by) {
    filters.push("r.generated_by = :generatedBy");
    replacements.generatedBy = query.generated_by;
  }
  if (query.xray_id) {
    filters.push("r.xray_id = :xrayId");
    replacements.xrayId = query.xray_id;
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows] = await sequelize.query(
    `
    SELECT
      r.id,
      r.xray_id,
      r.generated_by,
      r.report_text,
      x.patient_id,
      x.original_filename,
      patient.full_name AS patient_name,
      generator.full_name AS generated_by_name
    FROM reports r
    JOIN xrays x ON x.id = r.xray_id
    LEFT JOIN users patient ON patient.id = x.patient_id
    LEFT JOIN users generator ON generator.id = r.generated_by
    ${where}
    ORDER BY r.id DESC
    `,
    { replacements }
  );
  return rows;
};

const listAdminActivityLogs = async (query = {}) => {
  const replacements = {
    limit: Number(query.limit || 100),
    offset: Number(query.offset || 0),
  };
  const filters = [];

  if (query.user_id) {
    filters.push("al.user_id = :userId");
    replacements.userId = query.user_id;
  }
  if (query.action) {
    filters.push("al.action LIKE :action");
    replacements.action = `%${query.action}%`;
  }
  if (query.date_from) {
    filters.push("al.created_at >= :dateFrom");
    replacements.dateFrom = query.date_from;
  }
  if (query.date_to) {
    filters.push("al.created_at <= :dateTo");
    replacements.dateTo = query.date_to;
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows] = await sequelize.query(
    `
    SELECT
      al.id,
      al.user_id,
      al.action,
      al.created_at,
      u.full_name,
      u.email
    FROM activity_logs al
    LEFT JOIN users u ON u.id = al.user_id
    ${where}
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT :limit OFFSET :offset
    `,
    { replacements }
  );
  return rows;
};

const getAdminActivityLog = (logId) =>
  getActivityLogById({ actor: { id: 0, role: "admin" }, logId });

const listAdminMessageReports = async ({ actorId, query = {} }) => {
  let reports = await listMessageReports({ actorId });
  if (query.reported_by) {
    reports = reports.filter((report) => Number(report.reported_by) === Number(query.reported_by));
  }
  const offset = Number(query.offset || 0);
  const limit = Number(query.limit || reports.length);
  return reports.slice(offset, offset + limit);
};
const getAdminMessageReport = ({ actorId, reportId }) => getMessageReportById({ actorId, reportId });
const updateAdminMessageReport = async ({ actorId, reportId, payload }) => {
  if (payload.reason || payload.admin_note) {
    return updateMessageReport({
      actorId,
      reportId,
      payload: { reason: payload.reason || payload.admin_note },
    });
  }
  return getAdminMessageReport({ actorId, reportId });
};

const listDoctorAiFeedback = () => listFeedbackForAdmin();
const getDoctorAiFeedbackFile = ({ feedbackId, kind }) =>
  getAdminFeedbackFile({ feedbackId, kind });
const listCustomerCareFeedback = (query = {}) =>
  listCustomerCareFeedbackForAdmin({
    limit: query.limit,
    offset: query.offset,
  });

module.exports = {
  getDashboard,
  listUsers,
  createUser,
  getUser,
  updateUser,
  updateUserStatus,
  listDentists,
  getDentist,
  updateDentist,
  assignDentistClinic,
  listPatients,
  getPatient,
  assignPatientClinic,
  listAppointments,
  updateAppointmentStatus,
  listAdminSchedules,
  createAdminSchedule,
  updateAdminSchedule,
  deleteAdminSchedule,
  previewDoctorSlotGeneration,
  generateDoctorSlots,
  listXrays,
  listAiRuns,
  getAiRun,
  listReports,
  listAdminMessageReports,
  getAdminMessageReport,
  updateAdminMessageReport,
  listDoctorAiFeedback,
  getDoctorAiFeedbackFile,
  listCustomerCareFeedback,
  listAdminActivityLogs,
  getAdminActivityLog,
};
