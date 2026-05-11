const ApiError = require("../../utils/ApiError");
const {
  ChatSession,
  Clinic,
  MedicationSchedule,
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

const getMyClinicConversation = async ({ userId }) => {
  const session = await ChatSession.findOne({
    where: {
      type: "patient_dentist",
      patient_id: userId,
      status: "active",
    },
    include: [
      { model: User, as: "dentist", attributes: ["id", "full_name", "email", "phone"] },
      { model: Clinic, as: "clinic", attributes: ["id", "name"] },
    ],
    order: [["last_message_at", "DESC"], ["created_at", "DESC"], ["id", "DESC"]],
  });

  if (!session) {
    return null;
  }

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
    last_message_at: session.last_message_at || session.created_at,
    last_message: lastMessage?.body || "",
  };
};

const listMyClinicMessages = async ({ userId }) => {
  const conversation = await getMyClinicConversation({ userId });
  if (!conversation) {
    throw new ApiError(404, "Clinic conversation not found");
  }

  return listMessagesBySessionId({ sessionId: conversation.id });
};

const sendMyClinicMessage = async ({ userId, body }) => {
  if (!body || !String(body).trim()) {
    throw new ApiError(400, "body is required");
  }

  const conversation = await getMyClinicConversation({ userId });
  if (!conversation) {
    throw new ApiError(404, "Clinic conversation not found");
  }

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
    .map((day) => Number(day)),
  start_date: row.start_date,
  duration_days: Number(row.duration_days || 0),
  color: row.color || "#ff6f75",
  source: row.source,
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

  return rows.map(mapMedicationScheduleRow);
};

const createMyMedicationSchedule = async ({ userId, payload }) => {
  const name = String(payload.name || "").trim();
  if (!name) {
    throw new ApiError(400, "name is required");
  }

  const days = Array.isArray(payload.days) ? payload.days : [];
  if (days.length === 0) {
    throw new ApiError(400, "days is required");
  }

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
        start_date: payload.start_date,
        duration_days: payload.duration_days || 30,
        days_of_week: days.map((day) => Number(day)).join(","),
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
      days: days.map((day) => Number(day)),
      start_date: schedule.start_date,
      duration_days: Number(schedule.duration_days),
      color: schedule.color,
      source: "patient",
    };
  });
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

module.exports = {
  listPatients,
  getPatientByUserId,
  assignPatientClinic,
  acceptClinicInvite,
  getMyClinicConversation,
  listMyClinicMessages,
  sendMyClinicMessage,
  listMyMedicationSchedules,
  createMyMedicationSchedule,
  deleteMyMedicationSchedule,
};
