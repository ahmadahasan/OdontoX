const { Op } = require("sequelize");
const ApiError = require("../../utils/ApiError");
const {
  MedicationSchedule,
  MedicineMaster,
  Prescription,
  PrescriptionItem,
  User,
} = require("../../models");

const prescriptionInclude = [
  { model: User, as: "patient", required: true, attributes: ["id", "full_name"] },
  { model: User, as: "creator", required: true, attributes: ["id", "full_name"] },
  { model: User, as: "reviewer", required: false, attributes: ["id", "full_name"] },
  {
    model: PrescriptionItem,
    as: "items",
    required: false,
    include: [
      {
        model: MedicineMaster,
        as: "medicine",
        required: true,
        attributes: ["id", "name", "default_dosage"],
      },
      {
        model: MedicationSchedule,
        as: "schedules",
        required: false,
      },
    ],
  },
];

const mapSchedule = (schedule) => ({
  id: Number(schedule.id),
  prescription_item_id: Number(schedule.prescription_item_id),
  start_date: schedule.start_date,
  duration_days: schedule.duration_days,
  days_of_week: schedule.days_of_week,
  color: schedule.color,
});

const mapItem = (item) => ({
  id: Number(item.id),
  prescription_id: Number(item.prescription_id),
  medicine_id: Number(item.medicine_id),
  dosage: item.dosage,
  instructions: item.instructions,
  medicine_name: item.medicine?.name || null,
  default_dosage: item.medicine?.default_dosage || null,
  schedules: (item.schedules || []).map(mapSchedule),
});

const mapPrescription = (prescription) => ({
  id: Number(prescription.id),
  patient_id: Number(prescription.patient_id),
  created_by: Number(prescription.created_by),
  source: prescription.source,
  title: prescription.title,
  description: prescription.description,
  status: prescription.status,
  reviewed_by: prescription.reviewed_by ? Number(prescription.reviewed_by) : null,
  reviewed_at: prescription.reviewed_at,
  created_at: prescription.created_at,
  expires_at: prescription.expires_at,
  version: prescription.version,
  patient_name: prescription.patient?.full_name || null,
  created_by_name: prescription.creator?.full_name || null,
  reviewed_by_name: prescription.reviewer?.full_name || null,
  items: (prescription.items || []).map(mapItem),
});

const buildPrescriptionWhere = (user) => {
  if (user.role === "patient") {
    return { patient_id: user.id };
  }

  if (user.role === "dentist") {
    return {
      [Op.or]: [{ created_by: user.id }, { reviewed_by: user.id }],
    };
  }

  return {};
};

const getPrescriptionRecord = async (prescriptionId) => {
  const prescription = await Prescription.findByPk(prescriptionId, {
    include: prescriptionInclude,
    order: [
      [{ model: PrescriptionItem, as: "items" }, "id", "ASC"],
      [
        { model: PrescriptionItem, as: "items" },
        { model: MedicationSchedule, as: "schedules" },
        "id",
        "ASC",
      ],
    ],
  });

  if (!prescription) {
    throw new ApiError(404, "Prescription not found");
  }

  return prescription;
};

const ensurePrescriptionAccess = async (prescription, user) => {
  if (user.role === "admin") {
    return prescription;
  }

  if (user.role === "patient" && Number(prescription.patient_id) === Number(user.id)) {
    return prescription;
  }

  if (
    user.role === "dentist" &&
    (Number(prescription.created_by) === Number(user.id) ||
      Number(prescription.reviewed_by) === Number(user.id))
  ) {
    return prescription;
  }

  throw new ApiError(404, "Prescription not found");
};

const listPrescriptions = async (user) => {
  const where = buildPrescriptionWhere(user);
  const prescriptions = await Prescription.findAll({
    where,
    include: prescriptionInclude,
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
      [{ model: PrescriptionItem, as: "items" }, "id", "ASC"],
      [
        { model: PrescriptionItem, as: "items" },
        { model: MedicationSchedule, as: "schedules" },
        "id",
        "ASC",
      ],
    ],
  });

  return prescriptions.map(mapPrescription);
};

const getPrescriptionById = async ({ prescriptionId, user }) => {
  const prescription = await ensurePrescriptionAccess(
    await getPrescriptionRecord(prescriptionId),
    user
  );
  return mapPrescription(prescription);
};

const createPrescription = async ({
  patient_id,
  created_by,
  source,
  title = null,
  description = null,
  status = "approved",
}) => {
  const prescription = await Prescription.create({
    patient_id,
    created_by,
    source,
    title,
    description,
    status,
    created_at: new Date(),
    version: 1,
  });

  return getPrescriptionById({
    prescriptionId: prescription.id,
    user: { id: created_by, role: source === "patient" ? "patient" : "dentist" },
  });
};

const updatePrescriptionStatus = async ({ prescriptionId, user, status }) => {
  const prescription = await ensurePrescriptionAccess(
    await getPrescriptionRecord(prescriptionId),
    user
  );

  await prescription.update({
    status,
    reviewed_by: user.role === "dentist" ? user.id : null,
    reviewed_at: user.role === "dentist" ? new Date() : null,
    version: (prescription.version || 1) + 1,
  });

  return getPrescriptionById({ prescriptionId, user });
};

const addPrescriptionItem = async ({
  prescriptionId,
  user,
  medicine_id,
  dosage = null,
  instructions = null,
}) => {
  await ensurePrescriptionAccess(await getPrescriptionRecord(prescriptionId), user);

  const item = await PrescriptionItem.create({
    prescription_id: prescriptionId,
    medicine_id,
    dosage,
    instructions,
  });

  const hydrated = await PrescriptionItem.findByPk(item.id, {
    include: [
      { model: MedicineMaster, as: "medicine", required: true },
      { model: MedicationSchedule, as: "schedules", required: false },
    ],
  });

  return mapItem(hydrated);
};

const updatePrescriptionItem = async ({
  prescriptionId,
  itemId,
  user,
  medicine_id,
  dosage = null,
  instructions = null,
}) => {
  await ensurePrescriptionAccess(await getPrescriptionRecord(prescriptionId), user);

  const item = await PrescriptionItem.findOne({
    where: {
      id: itemId,
      prescription_id: prescriptionId,
    },
    include: [
      { model: MedicineMaster, as: "medicine", required: true },
      { model: MedicationSchedule, as: "schedules", required: false },
    ],
  });

  if (!item) {
    throw new ApiError(404, "Prescription item not found");
  }

  await item.update({
    medicine_id,
    dosage,
    instructions,
  });

  return mapItem(await PrescriptionItem.findByPk(itemId, {
    include: [
      { model: MedicineMaster, as: "medicine", required: true },
      { model: MedicationSchedule, as: "schedules", required: false },
    ],
  }));
};

const deletePrescriptionItem = async ({ prescriptionId, itemId, user }) => {
  await ensurePrescriptionAccess(await getPrescriptionRecord(prescriptionId), user);

  const item = await PrescriptionItem.findOne({
    where: {
      id: itemId,
      prescription_id: prescriptionId,
    },
  });

  if (!item) {
    throw new ApiError(404, "Prescription item not found");
  }

  await item.destroy();
  return { id: Number(itemId), deleted: true };
};

const createMedicationSchedule = async ({
  itemId,
  start_date,
  duration_days,
  days_of_week = null,
  color = null,
}) => {
  const item = await PrescriptionItem.findByPk(itemId);
  if (!item) {
    throw new ApiError(404, "Prescription item not found");
  }

  const schedule = await MedicationSchedule.create({
    prescription_item_id: itemId,
    start_date,
    duration_days,
    days_of_week: Array.isArray(days_of_week) ? days_of_week.join(",") : days_of_week,
    color,
  });

  return mapSchedule(schedule);
};

const updateMedicationSchedule = async ({
  itemId,
  scheduleId,
  start_date,
  duration_days,
  days_of_week = null,
  color = null,
}) => {
  const schedule = await MedicationSchedule.findOne({
    where: {
      id: scheduleId,
      prescription_item_id: itemId,
    },
  });

  if (!schedule) {
    throw new ApiError(404, "Medication schedule not found");
  }

  await schedule.update({
    start_date,
    duration_days,
    days_of_week: Array.isArray(days_of_week) ? days_of_week.join(",") : days_of_week,
    color,
  });

  return mapSchedule(schedule);
};

const deleteMedicationSchedule = async ({ itemId, scheduleId }) => {
  const schedule = await MedicationSchedule.findOne({
    where: {
      id: scheduleId,
      prescription_item_id: itemId,
    },
  });

  if (!schedule) {
    throw new ApiError(404, "Medication schedule not found");
  }

  await schedule.destroy();
  return { id: Number(scheduleId), deleted: true };
};

module.exports = {
  listPrescriptions,
  getPrescriptionById,
  createPrescription,
  updatePrescriptionStatus,
  addPrescriptionItem,
  updatePrescriptionItem,
  deletePrescriptionItem,
  createMedicationSchedule,
  updateMedicationSchedule,
  deleteMedicationSchedule,
};
