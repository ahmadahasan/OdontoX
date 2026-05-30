const { Op } = require("sequelize");
const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const {
  Appointment,
  AiRun,
  ChatSession,
  Message,
  Notification,
  Detection,
  Patient,
  Prescription,
  Role,
  TimeSlot,
  User,
  Xray,
} = require("../../models");
const { createNotification } = require("../../services/notification.service");
const {
  insertMessageRecord,
  listMessagesBySessionId,
} = require("../messages/message.store");
const {
  listSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  listTimeSlots,
  createTimeSlot,
  updateTimeSlot,
  updateAppointmentStatus,
} = require("../appointments/appointment.service");
const { createPrescription } = require("../prescriptions/prescription.service");
const {
  createReview,
  updateReview,
} = require("../reviews/review.service");
const {
  createTreatmentPlan,
} = require("../treatment-plans/treatment-plan.service");
const { createReferral } = require("../referrals/referral.service");

const getDentistClinicId = async (dentistId) => {
  const [rows] = await sequelize.query(
    "SELECT clinic_id FROM dentists WHERE user_id = :dentistId LIMIT 1",
    { replacements: { dentistId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Dentist profile not found");
  }

  return rows[0].clinic_id || null;
};

const getDentistClinic = async (dentistId) => {
  const [rows] = await sequelize.query(
    `
    SELECT d.clinic_id, c.name AS clinic_name, u.full_name AS dentist_name
    FROM dentists d
    JOIN users u ON u.id = d.user_id
    LEFT JOIN clinics c ON c.id = d.clinic_id
    WHERE d.user_id = :dentistId
    LIMIT 1
    `,
    { replacements: { dentistId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Dentist profile not found");
  }

  if (!rows[0].clinic_id) {
    throw new ApiError(400, "Dentist is not assigned to a clinic");
  }

  return {
    clinic_id: Number(rows[0].clinic_id),
    clinic_name: rows[0].clinic_name || "your clinic",
    dentist_name: rows[0].dentist_name || "Your dentist",
  };
};

const getDentistClinicForSearch = async (dentistId) => {
  const [rows] = await sequelize.query(
    `
    SELECT d.clinic_id, c.name AS clinic_name, u.full_name AS dentist_name
    FROM dentists d
    JOIN users u ON u.id = d.user_id
    LEFT JOIN clinics c ON c.id = d.clinic_id
    WHERE d.user_id = :dentistId
    LIMIT 1
    `,
    { replacements: { dentistId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Dentist profile not found");
  }

  return {
    clinic_id: rows[0].clinic_id ? Number(rows[0].clinic_id) : null,
    clinic_name: rows[0].clinic_name || "your clinic",
    dentist_name: rows[0].dentist_name || "Your dentist",
  };
};

const assertOwnedSchedule = async ({ dentistId, scheduleId }) => {
  const [rows] = await sequelize.query(
    "SELECT id FROM schedules WHERE id = :scheduleId AND dentist_id = :dentistId LIMIT 1",
    { replacements: { dentistId, scheduleId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Schedule not found");
  }
};

const assertOwnedSlot = async ({ dentistId, slotId }) => {
  const [rows] = await sequelize.query(
    "SELECT id FROM time_slots WHERE id = :slotId AND dentist_id = :dentistId LIMIT 1",
    { replacements: { dentistId, slotId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Time slot not found");
  }
};

const assertCanAccessPatient = async ({ dentistId, patientId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT p.user_id
    FROM patients p
    LEFT JOIN dentists d ON d.user_id = :dentistId
    WHERE p.user_id = :patientId
      AND (
        (d.clinic_id IS NOT NULL AND p.clinic_id = d.clinic_id)
        OR EXISTS (
          SELECT 1 FROM appointments a
          WHERE a.patient_id = p.user_id AND a.dentist_id = :dentistId
        )
        OR EXISTS (
          SELECT 1 FROM xrays x
          JOIN dentist_reviews dr ON dr.xray_id = x.id
          WHERE x.patient_id = p.user_id AND dr.dentist_id = :dentistId
        )
        OR EXISTS (
          SELECT 1 FROM treatment_plans tp
          WHERE tp.patient_id = p.user_id AND tp.dentist_id = :dentistId
        )
        OR EXISTS (
          SELECT 1 FROM prescriptions pr
          WHERE pr.patient_id = p.user_id
            AND (pr.created_by = :dentistId OR pr.reviewed_by = :dentistId)
        )
        OR EXISTS (
          SELECT 1 FROM chat_sessions cs
          WHERE cs.patient_id = p.user_id AND cs.dentist_id = :dentistId
        )
      )
    LIMIT 1
    `,
    { replacements: { dentistId, patientId } }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Patient not found");
  }
};

const listMyPatients = async ({ dentistId, query = {} }) => {
  const replacements = {
    dentistId,
    q: `%${query.q || ""}%`,
    limit: Number(query.limit || 100),
    offset: Number(query.offset || 0),
  };

  const filters = [];
  if (query.q) {
    filters.push("(u.full_name LIKE :q OR u.email LIKE :q OR u.phone LIKE :q)");
  }

  if (query.clinic_id) {
    filters.push("p.clinic_id = :clinicId");
    replacements.clinicId = query.clinic_id;
  }

  if (query.has_pending_review === "true" || query.has_pending_review === true) {
    filters.push(`
      EXISTS (
        SELECT 1
        FROM xrays x
        LEFT JOIN dentist_reviews dr
          ON dr.xray_id = x.id AND dr.dentist_id = :dentistId
        WHERE x.patient_id = p.user_id
          AND (dr.id IS NULL OR dr.status = 'pending')
      )
    `);
  }

  const where = filters.length ? `AND ${filters.join(" AND ")}` : "";
  const [rows] = await sequelize.query(
    `
    SELECT DISTINCT
      p.user_id,
      p.clinic_id,
      p.assigned_at,
      u.full_name,
      u.email,
      u.phone,
      c.name AS clinic_name
    FROM patients p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN clinics c ON c.id = p.clinic_id
    LEFT JOIN dentists d ON d.user_id = :dentistId
    WHERE (
      (d.clinic_id IS NOT NULL AND p.clinic_id = d.clinic_id)
      OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.user_id AND a.dentist_id = :dentistId)
      OR EXISTS (
        SELECT 1 FROM xrays x
        JOIN dentist_reviews dr ON dr.xray_id = x.id
        WHERE x.patient_id = p.user_id AND dr.dentist_id = :dentistId
      )
      OR EXISTS (SELECT 1 FROM treatment_plans tp WHERE tp.patient_id = p.user_id AND tp.dentist_id = :dentistId)
      OR EXISTS (
        SELECT 1 FROM prescriptions pr
        WHERE pr.patient_id = p.user_id AND (pr.created_by = :dentistId OR pr.reviewed_by = :dentistId)
      )
      OR EXISTS (SELECT 1 FROM chat_sessions cs WHERE cs.patient_id = p.user_id AND cs.dentist_id = :dentistId)
    )
    ${where}
    ORDER BY u.full_name ASC
    LIMIT :limit OFFSET :offset
    `,
    { replacements }
  );

  return rows.map((row) => ({
    ...row,
    user_id: Number(row.user_id),
    clinic_id: row.clinic_id ? Number(row.clinic_id) : null,
  }));
};

const searchPatientsForInvite = async ({ dentistId, query = {} }) => {
  const clinic = await getDentistClinicForSearch(dentistId);
  const q = String(query.q || "").trim();

  if (q.length < 2) {
    return { rows: [], meta: {} };
  }

  if (!clinic.clinic_id) {
    return {
      rows: [],
      meta: {
        search_unavailable_reason: "clinic_unassigned",
      },
    };
  }

  const [rows] = await sequelize.query(
    `
    SELECT
      u.id AS user_id,
      u.full_name,
      u.email,
      u.phone,
      p.clinic_id,
      c.name AS clinic_name,
      EXISTS (
        SELECT 1
        FROM notifications n
        WHERE n.user_id = u.id
          AND n.type = 'clinic_invite'
          AND n.related_type = 'clinic_invite'
          AND n.related_id = :clinicId
          AND n.is_read = 0
      ) AS has_pending_invite
    FROM users u
    JOIN roles r ON r.id = u.role_id AND r.name = 'patient'
    LEFT JOIN patients p ON p.user_id = u.id
    LEFT JOIN clinics c ON c.id = p.clinic_id
    WHERE u.is_active = 1
      AND (p.clinic_id = :clinicId OR p.clinic_id IS NULL)
      AND (
        u.full_name LIKE :q
        OR u.email LIKE :q
        OR u.phone LIKE :q
        OR CAST(u.id AS CHAR) LIKE :q
      )
    ORDER BY
      CASE WHEN p.clinic_id = :clinicId THEN 0 ELSE 1 END,
      u.full_name ASC
    LIMIT 20
    `,
    {
      replacements: {
        clinicId: clinic.clinic_id,
        q: `%${q}%`,
      },
    }
  );

  return {
    rows: rows.map((row) => ({
      user_id: Number(row.user_id),
      full_name: row.full_name,
      email: row.email,
      phone: row.phone,
      clinic_id: row.clinic_id ? Number(row.clinic_id) : null,
      clinic_name: row.clinic_name || null,
      is_in_my_clinic: Number(row.clinic_id) === clinic.clinic_id,
      has_pending_invite: Boolean(row.has_pending_invite),
    })),
    meta: {},
  };
};

const listSameClinicSpecialists = async ({ dentistId, query = {} }) => {
  const clinic = await getDentistClinicForSearch(dentistId);
  const q = String(query.q || "").trim();

  if (!clinic.clinic_id) {
    return {
      rows: [],
      meta: {
        search_unavailable_reason: "clinic_unassigned",
      },
    };
  }

  const replacements = {
    dentistId,
    clinicId: clinic.clinic_id,
    q: `%${q}%`,
  };
  const searchFilter = q
    ? "AND (u.full_name LIKE :q OR u.email LIKE :q OR d.specialization LIKE :q)"
    : "";

  const [rows] = await sequelize.query(
    `
    SELECT
      d.user_id AS dentist_id,
      u.full_name,
      u.email,
      d.specialization
    FROM dentists d
    JOIN users u ON u.id = d.user_id
    WHERE d.clinic_id = :clinicId
      AND d.user_id <> :dentistId
      AND u.is_active = 1
      ${searchFilter}
    ORDER BY u.full_name ASC, d.user_id ASC
    LIMIT 50
    `,
    { replacements }
  );

  return {
    rows: rows.map((row) => ({
      dentist_id: Number(row.dentist_id),
      full_name: row.full_name,
      specialization: row.specialization || null,
      email: row.email || null,
    })),
    meta: {},
  };
};

const resolveSameClinicSpecialistEmail = async ({ dentistId, specialistDentistId, specialistEmail }) => {
  const clinic = await getDentistClinic(dentistId);
  const filters = ["d.user_id <> :dentistId", "d.clinic_id = :clinicId", "u.is_active = 1"];
  const replacements = {
    dentistId,
    clinicId: clinic.clinic_id,
  };

  if (specialistDentistId) {
    filters.push("d.user_id = :specialistDentistId");
    replacements.specialistDentistId = specialistDentistId;
  } else if (specialistEmail) {
    filters.push("u.email = :specialistEmail");
    replacements.specialistEmail = specialistEmail;
  } else {
    throw new ApiError(400, "Specialist is required");
  }

  const [rows] = await sequelize.query(
    `
    SELECT u.email
    FROM dentists d
    JOIN users u ON u.id = d.user_id
    WHERE ${filters.join(" AND ")}
    LIMIT 1
    `,
    { replacements }
  );

  if (rows.length === 0 || !rows[0].email) {
    throw new ApiError(404, "Specialist not found in your clinic");
  }

  return rows[0].email;
};

const invitePatientToClinic = async ({ dentistId, patientId }) => {
  if (!patientId) {
    throw new ApiError(400, "patient_id is required");
  }

  const clinic = await getDentistClinic(dentistId);
  const patient = await User.findByPk(patientId, {
    include: [{ model: Role, as: "role" }],
  });

  if (!patient || patient.role?.name !== "patient") {
    throw new ApiError(404, "Patient not found");
  }

  const existingPatient = await Patient.findByPk(patientId);
  if (existingPatient?.clinic_id && Number(existingPatient.clinic_id) === clinic.clinic_id) {
    throw new ApiError(400, "Patient is already in your clinic");
  }

  const existingInvite = await Notification.findOne({
    where: {
      user_id: patientId,
      type: "clinic_invite",
      related_type: "clinic_invite",
      related_id: clinic.clinic_id,
      is_read: false,
    },
  });

  if (existingInvite) {
    return existingInvite;
  }

  return createNotification({
    user_id: patientId,
    type: "clinic_invite",
    title: "Clinic invitation",
    body: `${clinic.dentist_name} invited you to join ${clinic.clinic_name}.`,
    related_id: clinic.clinic_id,
    related_type: "clinic_invite",
    action_url: `/clinic-invites?dentist_id=${dentistId}`,
    priority: "high",
  });
};

const countMyPatients = async (dentistId) => {
  const [rows] = await sequelize.query(
    `
    SELECT COUNT(DISTINCT p.user_id) AS count
    FROM patients p
    LEFT JOIN dentists d ON d.user_id = :dentistId
    WHERE (
      (d.clinic_id IS NOT NULL AND p.clinic_id = d.clinic_id)
      OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.user_id AND a.dentist_id = :dentistId)
      OR EXISTS (
        SELECT 1 FROM xrays x
        JOIN dentist_reviews dr ON dr.xray_id = x.id
        WHERE x.patient_id = p.user_id AND dr.dentist_id = :dentistId
      )
      OR EXISTS (SELECT 1 FROM treatment_plans tp WHERE tp.patient_id = p.user_id AND tp.dentist_id = :dentistId)
      OR EXISTS (
        SELECT 1 FROM prescriptions pr
        WHERE pr.patient_id = p.user_id AND (pr.created_by = :dentistId OR pr.reviewed_by = :dentistId)
      )
      OR EXISTS (SELECT 1 FROM chat_sessions cs WHERE cs.patient_id = p.user_id AND cs.dentist_id = :dentistId)
    )
    `,
    { replacements: { dentistId } }
  );

  return Number(rows[0]?.count || 0);
};

const getMyPatient = async ({ dentistId, patientId }) => {
  await assertCanAccessPatient({ dentistId, patientId });

  const [rows] = await sequelize.query(
    `
    SELECT
      p.user_id,
      p.clinic_id,
      p.assigned_at,
      u.full_name,
      u.email,
      u.phone,
      u.date_of_birth,
      u.medical_conditions,
      u.current_medications,
      c.name AS clinic_name,
      up.share_data_with_dentists,
      up.share_data_for_research
    FROM patients p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN clinics c ON c.id = p.clinic_id
    LEFT JOIN user_privacy up ON up.user_id = p.user_id
    WHERE p.user_id = :patientId
    LIMIT 1
    `,
    { replacements: { patientId } }
  );

  return rows[0];
};

const assertOwnedConversation = async ({ dentistId, sessionId }) => {
  const session = await ChatSession.findOne({
    where: {
      id: sessionId,
      type: "patient_dentist",
      dentist_id: dentistId,
      status: "active",
    },
  });

  if (!session) {
    throw new ApiError(404, "Conversation not found");
  }

  return session;
};

const listMyConversations = async ({ dentistId, query = {} }) => {
  const replacements = {
    dentistId,
    q: `%${query.q || ""}%`,
  };
  const searchFilter = query.q
    ? "AND (patient.full_name LIKE :q OR patient.email LIKE :q OR patient.phone LIKE :q)"
    : "";

  const [rows] = await sequelize.query(
    `
    SELECT
      cs.id,
      cs.patient_id,
      cs.dentist_id,
      cs.clinic_id,
      cs.title,
      cs.created_at,
      cs.last_message_at,
      patient.full_name AS patient_name,
      patient.email AS patient_email,
      patient.phone AS patient_phone,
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
      ) AS last_message_at
    FROM chat_sessions cs
    JOIN users patient ON patient.id = cs.patient_id
    WHERE cs.type = 'patient_dentist'
      AND cs.dentist_id = :dentistId
      AND cs.status = 'active'
      ${searchFilter}
    ORDER BY COALESCE(cs.last_message_at, cs.created_at) DESC, cs.id DESC
    `,
    { replacements }
  );

  return rows.map((row) => {
    let lastMessage = "";
    try {
      lastMessage = JSON.parse(row.last_message_body || "{}").text || row.last_message_body || "";
    } catch (_error) {
      lastMessage = row.last_message_body || "";
    }

    return {
      id: Number(row.id),
      patient_id: row.patient_id ? Number(row.patient_id) : null,
      dentist_id: row.dentist_id ? Number(row.dentist_id) : null,
      clinic_id: row.clinic_id ? Number(row.clinic_id) : null,
      title: row.title,
      patient_name: row.patient_name,
      patient_email: row.patient_email,
      patient_phone: row.patient_phone,
      last_message: lastMessage,
      last_message_at: row.last_message_at || row.created_at,
      created_at: row.created_at,
    };
  });
};

const listMyConversationMessages = async ({ dentistId, sessionId }) => {
  await assertOwnedConversation({ dentistId, sessionId });
  return listMessagesBySessionId({ sessionId });
};

const sendMyConversationMessage = async ({ dentistId, sessionId, body }) => {
  if (!body || !String(body).trim()) {
    throw new ApiError(400, "body is required");
  }

  const session = await assertOwnedConversation({ dentistId, sessionId });
  const message = await insertMessageRecord({
    channel: "patient_dentist",
    senderId: dentistId,
    receiverId: session.patient_id,
    sessionId,
    payload: {
      type: "text",
      text: String(body).trim(),
    },
  });

  await session.update({ last_message_at: new Date() });

  if (session.patient_id) {
    await createNotification({
      user_id: session.patient_id,
      type: "new_message",
      title: "New message",
      body: "Your dentist sent you a new message.",
      related_id: message.id,
      related_type: "message",
      action_url: `/messages/${session.id}`,
      priority: "medium",
    });
  }

  return message;
};

const listMyAppointments = async ({ dentistId, query = {} }) => {
  const where = { dentist_id: dentistId };
  const slotWhere = {};

  if (query.status) {
    where.status = query.status;
  }
  if (query.patient_id) {
    where.patient_id = query.patient_id;
  }
  if (query.date_from || query.date_to) {
    slotWhere.slot_date = {};
    if (query.date_from) {
      slotWhere.slot_date[Op.gte] = query.date_from;
    }
    if (query.date_to) {
      slotWhere.slot_date[Op.lte] = query.date_to;
    }
  }

  const appointments = await Appointment.findAll({
    where,
    include: [
      { model: TimeSlot, as: "slot", required: true, where: slotWhere },
      { model: User, as: "patient", required: false },
      { model: User, as: "dentist", required: false },
    ],
    order: [
      [{ model: TimeSlot, as: "slot" }, "slot_date", "DESC"],
      [{ model: TimeSlot, as: "slot" }, "start_time", "DESC"],
      ["id", "DESC"],
    ],
  });

  return appointments.map((appointment) => ({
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
  }));
};

const listRecentDashboardActivity = async (dentistId) => {
  const [rows] = await sequelize.query(
    `
    SELECT id, type, action, message, created_at
    FROM (
      SELECT
        CONCAT('appointment-', a.id) AS id,
        'appointment' AS type,
        CONCAT(
          'Appointment ',
          COALESCE(a.status, 'updated'),
          ' with ',
          COALESCE(patient.full_name, 'Patient')
        ) AS action,
        CONCAT(
          'Appointment ',
          COALESCE(a.status, 'updated'),
          ' with ',
          COALESCE(patient.full_name, 'Patient')
        ) AS message,
        COALESCE(a.created_at, ts.created_at) AS created_at
      FROM appointments a
      LEFT JOIN time_slots ts ON ts.id = a.slot_id
      LEFT JOIN users patient ON patient.id = a.patient_id
      WHERE a.dentist_id = :dentistId
        AND COALESCE(a.created_at, ts.created_at) IS NOT NULL

      UNION ALL

      SELECT
        CONCAT('message-', m.id) AS id,
        'message' AS type,
        CONCAT('New patient message from ', COALESCE(patient.full_name, 'Patient')) AS action,
        CONCAT('New patient message from ', COALESCE(patient.full_name, 'Patient')) AS message,
        m.created_at
      FROM messages m
      JOIN chat_sessions cs ON cs.id = m.session_id
      LEFT JOIN users patient ON patient.id = cs.patient_id
      WHERE cs.type = 'patient_dentist'
        AND cs.dentist_id = :dentistId
        AND m.sender_id <> :dentistId
        AND m.created_at IS NOT NULL

      UNION ALL

      SELECT
        CONCAT('xray-', x.id) AS id,
        'xray' AS type,
        CONCAT('X-ray uploaded for ', COALESCE(patient.full_name, 'Patient')) AS action,
        CONCAT('X-ray uploaded for ', COALESCE(patient.full_name, 'Patient')) AS message,
        x.created_at
      FROM xrays x
      JOIN users patient ON patient.id = x.patient_id
      WHERE x.created_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM patients p
          LEFT JOIN dentists d ON d.user_id = :dentistId
          WHERE p.user_id = x.patient_id
            AND (
              (d.clinic_id IS NOT NULL AND p.clinic_id = d.clinic_id)
              OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.user_id AND a.dentist_id = :dentistId)
              OR EXISTS (SELECT 1 FROM chat_sessions cs WHERE cs.patient_id = p.user_id AND cs.dentist_id = :dentistId)
              OR EXISTS (SELECT 1 FROM treatment_plans tp WHERE tp.patient_id = p.user_id AND tp.dentist_id = :dentistId)
            )
        )

      UNION ALL

      SELECT
        CONCAT('ai-run-', ar.id) AS id,
        'report' AS type,
        CONCAT('AI analysis ', COALESCE(ar.status, 'updated'), ' for ', COALESCE(patient.full_name, 'Patient')) AS action,
        CONCAT('AI analysis ', COALESCE(ar.status, 'updated'), ' for ', COALESCE(patient.full_name, 'Patient')) AS message,
        ar.created_at
      FROM ai_runs ar
      JOIN xrays x ON x.id = ar.xray_id
      JOIN users patient ON patient.id = x.patient_id
      WHERE ar.created_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM patients p
          LEFT JOIN dentists d ON d.user_id = :dentistId
          WHERE p.user_id = x.patient_id
            AND (
              (d.clinic_id IS NOT NULL AND p.clinic_id = d.clinic_id)
              OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.user_id AND a.dentist_id = :dentistId)
              OR EXISTS (SELECT 1 FROM chat_sessions cs WHERE cs.patient_id = p.user_id AND cs.dentist_id = :dentistId)
              OR EXISTS (SELECT 1 FROM treatment_plans tp WHERE tp.patient_id = p.user_id AND tp.dentist_id = :dentistId)
            )
        )

      UNION ALL

      SELECT
        CONCAT('treatment-plan-', tp.id) AS id,
        'treatment_plan' AS type,
        CONCAT('Treatment plan created for ', COALESCE(patient.full_name, 'Patient')) AS action,
        CONCAT('Treatment plan created for ', COALESCE(patient.full_name, 'Patient')) AS message,
        tp.created_at
      FROM treatment_plans tp
      LEFT JOIN users patient ON patient.id = tp.patient_id
      WHERE tp.dentist_id = :dentistId
        AND tp.created_at IS NOT NULL
    ) activity
    ORDER BY created_at DESC, id DESC
    LIMIT 10
    `,
    { replacements: { dentistId } }
  );

  return rows;
};

const getDashboard = async ({ dentistId, query = {} }) => {
  const today = new Date().toISOString().slice(0, 10);
  const dateFrom = query.date_from || today;
  const dateTo = query.date_to || today;

  const [[appointmentCounts], [reviewCounts], [messageCounts], recentActivity, activePatients] =
    await Promise.all([
      sequelize.query(
        `
        SELECT COUNT(*) AS count
        FROM appointments a
        JOIN time_slots ts ON ts.id = a.slot_id
        WHERE a.dentist_id = :dentistId
          AND ts.slot_date BETWEEN :dateFrom AND :dateTo
        `,
        { replacements: { dentistId, dateFrom, dateTo } }
      ),
      sequelize.query(
        `
        SELECT COUNT(*) AS count
        FROM dentist_reviews dr
        JOIN xrays x ON x.id = dr.xray_id
        WHERE dr.dentist_id = :dentistId
          AND dr.status = 'pending'
        `,
        { replacements: { dentistId } }
      ),
      sequelize.query(
        `
        SELECT COUNT(*) AS count
        FROM messages m
        JOIN chat_sessions cs ON cs.id = m.session_id
        WHERE cs.dentist_id = :dentistId
          AND m.sender_id <> :dentistId
        `,
        { replacements: { dentistId } }
      ),
      listRecentDashboardActivity(dentistId),
      countMyPatients(dentistId),
    ]);

  return {
    appointments_today: Number(appointmentCounts[0]?.count || 0),
    pending_reviews: Number(reviewCounts[0]?.count || 0),
    active_patients: activePatients,
    unread_messages: Number(messageCounts[0]?.count || 0),
    recent_activity: recentActivity,
  };
};

const listMySchedules = ({ dentistId, query = {} }) =>
  listSchedules({ ...query, dentist_id: dentistId });

const createMySchedule = async ({ dentistId, payload }) => {
  const clinicId = payload.clinic_id || (await getDentistClinicId(dentistId));
  if (!clinicId || !payload.day_of_week || !payload.start_time || !payload.end_time || !payload.slot_duration) {
    throw new ApiError(400, "Missing required schedule fields");
  }
  return createSchedule({ ...payload, clinic_id: clinicId, dentist_id: dentistId });
};

const updateMySchedule = async ({ dentistId, scheduleId, payload }) => {
  await assertOwnedSchedule({ dentistId, scheduleId });
  return updateSchedule({
    scheduleId,
    values: { ...payload, dentist_id: dentistId },
  });
};

const deleteMySchedule = async ({ dentistId, scheduleId }) => {
  await assertOwnedSchedule({ dentistId, scheduleId });
  return deleteSchedule(scheduleId);
};

const listMySlots = ({ dentistId, query = {} }) =>
  listTimeSlots({ ...query, dentist_id: dentistId });

const createMySlot = async ({ dentistId, payload }) => {
  const clinicId = payload.clinic_id || (await getDentistClinicId(dentistId));
  if (!clinicId || !payload.slot_date || !payload.start_time || !payload.end_time) {
    throw new ApiError(400, "Missing required time slot fields");
  }
  return createTimeSlot({ ...payload, clinic_id: clinicId, dentist_id: dentistId });
};

const updateMySlot = async ({ dentistId, slotId, payload }) => {
  await assertOwnedSlot({ dentistId, slotId });
  return updateTimeSlot({
    slotId,
    values: { ...payload, dentist_id: dentistId },
  });
};

const listReviewQueue = async ({ dentistId, query = {} }) => {
  const replacements = { dentistId };
  const filters = [];

  if (query.patient_id) {
    filters.push("x.patient_id = :patientId");
    replacements.patientId = query.patient_id;
  }
  if (query.status) {
    filters.push("dr.status = :status");
    replacements.status = query.status;
  }
  if (query.date_from) {
    filters.push("x.created_at >= :dateFrom");
    replacements.dateFrom = query.date_from;
  }
  if (query.date_to) {
    filters.push("x.created_at <= :dateTo");
    replacements.dateTo = query.date_to;
  }

  const where = filters.length ? `AND ${filters.join(" AND ")}` : "";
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
      ar.id AS ai_run_id,
      ar.model_version,
      ar.status AS ai_status,
      ar.created_at AS ai_created_at,
      dr.id AS review_id,
      dr.status AS review_status,
      dr.notes AS review_notes,
      (
        SELECT r.id
        FROM reports r
        WHERE r.xray_id = x.id
        ORDER BY r.id DESC
        LIMIT 1
      ) AS report_id
    FROM xrays x
    JOIN users patient ON patient.id = x.patient_id
    LEFT JOIN ai_runs ar ON ar.id = (
      SELECT ar2.id FROM ai_runs ar2
      WHERE ar2.xray_id = x.id
      ORDER BY ar2.created_at DESC, ar2.id DESC
      LIMIT 1
    )
    JOIN dentist_reviews dr
      ON dr.id = (
        SELECT dr2.id
        FROM dentist_reviews dr2
        WHERE dr2.xray_id = x.id AND dr2.dentist_id = :dentistId
        ORDER BY dr2.id DESC
        LIMIT 1
      )
    WHERE (
      EXISTS (
        SELECT 1
        FROM patients p
        JOIN dentists d ON d.user_id = :dentistId
        WHERE p.user_id = x.patient_id
          AND d.clinic_id IS NOT NULL
          AND p.clinic_id = d.clinic_id
      )
      OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = x.patient_id AND a.dentist_id = :dentistId)
      OR EXISTS (SELECT 1 FROM chat_sessions cs WHERE cs.patient_id = x.patient_id AND cs.dentist_id = :dentistId)
    )
    ${where}
    ORDER BY x.created_at DESC, x.id DESC
    `,
    { replacements }
  );

  return rows;
};

const createMyReview = async ({ dentistId, xrayId, payload }) => {
  const xray = await Xray.findByPk(xrayId);
  if (!xray) {
    throw new ApiError(404, "X-ray not found");
  }
  await assertCanAccessPatient({ dentistId, patientId: xray.patient_id });
  return createReview({
    xray_id: xrayId,
    dentist_id: dentistId,
    notes: payload.notes,
    status: payload.status || "pending",
  });
};

const updateMyReview = ({ dentistId, reviewId, payload }) =>
  updateReview({
    reviewId,
    user: { id: dentistId, role: "dentist" },
    notes: payload.notes,
    status: payload.status || "pending",
  });

const listPatientXrays = async ({ dentistId, patientId }) => {
  await assertCanAccessPatient({ dentistId, patientId });
  const xrays = await Xray.findAll({
    where: { patient_id: patientId },
    include: [
      { model: User, as: "patient", required: false },
      {
        model: ChatSession,
        as: "session",
        required: false,
      },
    ],
    order: [["created_at", "DESC"], ["id", "DESC"]],
  });

  return xrays.map((xray) => ({
    id: Number(xray.id),
    patient_id: Number(xray.patient_id),
    uploaded_by: Number(xray.uploaded_by),
    original_filename: xray.original_filename,
    storage_path: xray.storage_path,
    sha256: xray.sha256,
    created_at: xray.created_at,
    session_id: xray.session_id ? Number(xray.session_id) : null,
    file_size: xray.file_size,
    mime_type: xray.mime_type,
  }));
};

const listPatientAiResults = async ({ dentistId, patientId }) => {
  await assertCanAccessPatient({ dentistId, patientId });
  const [rows] = await sequelize.query(
    `
    SELECT
      ar.id,
      ar.xray_id,
      ar.model_version,
      ar.created_at,
      ar.processed_image_path,
      ar.status,
      ar.processing_time_ms,
      ar.raw_output,
      x.original_filename,
      x.storage_path,
      GROUP_CONCAT(
        CONCAT(COALESCE(d.condition_name, ''), ':', COALESCE(d.confidence, ''))
        ORDER BY d.confidence DESC SEPARATOR '|'
      ) AS detections
    FROM ai_runs ar
    JOIN xrays x ON x.id = ar.xray_id
    LEFT JOIN detections d ON d.run_id = ar.id
    WHERE x.patient_id = :patientId
    GROUP BY ar.id
    ORDER BY ar.created_at DESC, ar.id DESC
    `,
    { replacements: { patientId } }
  );

  return rows.map((row) => ({
    ...row,
    id: Number(row.id),
    xray_id: row.xray_id ? Number(row.xray_id) : null,
    detections: String(row.detections || "")
      .split("|")
      .filter(Boolean)
      .map((item) => {
        const [condition_name, confidence] = item.split(":");
        return {
          condition_name,
          confidence: confidence ? Number(confidence) : null,
        };
      }),
  }));
};

const listPatientPrescriptions = async ({ dentistId, patientId }) => {
  await assertCanAccessPatient({ dentistId, patientId });
  return Prescription.findAll({
    where: { patient_id: patientId },
    order: [["created_at", "DESC"], ["id", "DESC"]],
  });
};

const listPatientTreatmentPlans = async ({ dentistId, patientId }) => {
  await assertCanAccessPatient({ dentistId, patientId });
  const [rows] = await sequelize.query(
    `
    SELECT
      tp.id,
      tp.patient_id,
      tp.dentist_id,
      tp.diagnosis_summary,
      tp.plan_text,
      tp.created_at,
      patient.full_name AS patient_name,
      dentist.full_name AS dentist_name
    FROM treatment_plans tp
    JOIN users patient ON patient.id = tp.patient_id
    JOIN users dentist ON dentist.id = tp.dentist_id
    WHERE tp.patient_id = :patientId
    ORDER BY tp.created_at DESC, tp.id DESC
    `,
    { replacements: { patientId } }
  );

  if (rows.length === 0) {
    return rows;
  }

  const [medications] = await sequelize.query(
    `
    SELECT id, treatment_plan_id, med_name, dosage, instructions
    FROM medications
    WHERE treatment_plan_id IN (:planIds)
    ORDER BY id ASC
    `,
    { replacements: { planIds: rows.map((row) => row.id) } }
  );

  const medicationMap = new Map();
  for (const medication of medications) {
    let instructions = medication.instructions || null;
    let schedule = {};
    try {
      const parsed = JSON.parse(medication.instructions || "{}");
      if (parsed.__odontox_schedule === true) {
        instructions = parsed.note || null;
        schedule = parsed.schedule || {};
      }
    } catch (_error) {
      instructions = medication.instructions || null;
    }

    const current = medicationMap.get(medication.treatment_plan_id) || [];
    current.push({
      ...medication,
      instructions,
      days_per_week: schedule.days_per_week || null,
      times_per_day: schedule.times_per_day || null,
      duration_days: schedule.duration_days || null,
      start_date: schedule.start_date || null,
      color: schedule.color || null,
    });
    medicationMap.set(medication.treatment_plan_id, current);
  }

  return rows.map((row) => ({
    ...row,
    medications: medicationMap.get(row.id) || [],
  }));
};

const createMyTreatmentPlan = async ({ dentistId, patientId, payload }) => {
  await assertCanAccessPatient({ dentistId, patientId });
  return createTreatmentPlan({
    patient_id: patientId,
    dentist_id: dentistId,
    diagnosis_summary: payload.diagnosis_summary,
    plan_text: payload.plan_text,
    medications: payload.medications || [],
  });
};

const createMyPrescription = async ({ dentistId, patientId, payload }) => {
  await assertCanAccessPatient({ dentistId, patientId });
  const prescription = await createPrescription({
    patient_id: patientId,
    created_by: dentistId,
    source: "doctor",
    title: payload.title,
    description: payload.description,
    status: "approved",
  });

  if (payload.expires_at) {
    await Prescription.update(
      { expires_at: payload.expires_at },
      { where: { id: prescription.id } }
    );
  }

  return prescription;
};

const createMyReferral = async ({ dentistId, xrayId, payload }) => {
  const xray = await Xray.findByPk(xrayId);
  if (!xray) {
    throw new ApiError(404, "X-ray not found");
  }
  await assertCanAccessPatient({ dentistId, patientId: xray.patient_id });

  const selectedSpecialistEmail = await resolveSameClinicSpecialistEmail({
    dentistId,
    specialistDentistId: payload.to_dentist_id,
    specialistEmail: payload.to_specialist_email,
  });

  return createReferral({
    xray_id: xrayId,
    from_dentist_id: dentistId,
    to_specialist_email: selectedSpecialistEmail || payload.to_specialist_email,
    note: payload.note,
  });
};

module.exports = {
  assertCanAccessPatient,
  getDashboard,
  listMyPatients,
  searchPatientsForInvite,
  listSameClinicSpecialists,
  invitePatientToClinic,
  getMyPatient,
  listMyConversations,
  listMyConversationMessages,
  sendMyConversationMessage,
  listMyAppointments,
  updateAppointmentStatus,
  listMySchedules,
  createMySchedule,
  updateMySchedule,
  deleteMySchedule,
  listMySlots,
  createMySlot,
  updateMySlot,
  listReviewQueue,
  createMyReview,
  updateMyReview,
  listPatientXrays,
  listPatientAiResults,
  listPatientPrescriptions,
  listPatientTreatmentPlans,
  createMyTreatmentPlan,
  createMyPrescription,
  createMyReferral,
};
