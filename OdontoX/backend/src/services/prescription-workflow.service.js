const Joi = require("joi");
const ApiError = require("../utils/ApiError");
const {
  MedicationSchedule,
  Prescription,
  PrescriptionItem,
  sequelize,
} = require("../models");
const { assertCanAccessPatient, getUserContext } = require("./access-control.service");
const { createNotification } = require("./notification.service");

const createPrescriptionSchema = Joi.object({
  patient_id: Joi.number().integer().positive().required(),
  source: Joi.string().valid("doctor", "patient", "ai").required(),
  title: Joi.string().trim().max(255).allow("", null).optional(),
  description: Joi.string().trim().allow("", null).optional(),
  expires_at: Joi.date().iso().allow(null).optional(),
});

const addItemSchema = Joi.object({
  medicine_id: Joi.number().integer().positive().required(),
  dosage: Joi.string().trim().max(100).allow("", null).optional(),
  instructions: Joi.string().trim().allow("", null).optional(),
});

const addScheduleSchema = Joi.object({
  start_date: Joi.date().iso().required(),
  duration_days: Joi.number().integer().positive().required(),
  days_of_week: Joi.alternatives()
    .try(Joi.array().items(Joi.string().valid("sun", "mon", "tue", "wed", "thu", "fri", "sat")), Joi.string())
    .allow(null)
    .optional(),
  color: Joi.string().trim().max(20).allow("", null).optional(),
});

const reviewSchema = Joi.object({
  action: Joi.string().valid("approve", "reject").required(),
  title: Joi.string().trim().max(255).allow("", null).optional(),
  description: Joi.string().trim().allow("", null).optional(),
});

const createPrescription = async ({ actorId, payload }) => {
  const { error, value } = createPrescriptionSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  await assertCanAccessPatient(actor, value.patient_id);

  let status = "approved";
  if (value.source === "ai") {
    status = "pending";
  }

  const prescription = await Prescription.create({
    patient_id: value.patient_id,
    created_by: actor.id,
    source: value.source,
    title: value.title || null,
    description: value.description || null,
    expires_at: value.expires_at || null,
    status,
    version: 1,
  });

  await createNotification({
    user_id: value.patient_id,
    type: "prescription_created",
    title: "Prescription created",
    body: value.title || "A new prescription has been created for you",
    related_id: prescription.id,
    related_type: "prescription",
    action_url: `/prescriptions/${prescription.id}`,
    priority: status === "pending" ? "high" : "medium",
  });

  return prescription;
};

const addPrescriptionItem = async ({ actorId, prescriptionId, payload }) => {
  const { error, value } = addItemSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const prescription = await Prescription.findByPk(prescriptionId);
  if (!prescription) {
    throw new ApiError(404, "Prescription not found");
  }

  await assertCanAccessPatient(actor, prescription.patient_id);

  return PrescriptionItem.create({
    prescription_id: prescription.id,
    medicine_id: value.medicine_id,
    dosage: value.dosage || null,
    instructions: value.instructions || null,
  });
};

const addMedicationSchedule = async ({ actorId, itemId, payload }) => {
  const { error, value } = addScheduleSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const item = await PrescriptionItem.findByPk(itemId, {
    include: [{ model: Prescription, as: "prescription" }],
  });

  if (!item || !item.prescription) {
    throw new ApiError(404, "Prescription item not found");
  }

  await assertCanAccessPatient(actor, item.prescription.patient_id);

  return MedicationSchedule.create({
    prescription_item_id: item.id,
    start_date: value.start_date,
    duration_days: value.duration_days,
    days_of_week: Array.isArray(value.days_of_week)
      ? value.days_of_week.join(",")
      : value.days_of_week || null,
    color: value.color || null,
  });
};

const reviewAiPrescription = async ({ actorId, prescriptionId, payload }) => {
  const { error, value } = reviewSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  if (!["dentist", "admin"].includes(actor.role)) {
    throw new ApiError(403, "Only dentist or admin can review prescriptions");
  }

  const prescription = await Prescription.findByPk(prescriptionId);
  if (!prescription) {
    throw new ApiError(404, "Prescription not found");
  }

  if (prescription.source !== "ai") {
    throw new ApiError(400, "Only AI-generated prescriptions can be reviewed");
  }

  await assertCanAccessPatient(actor, prescription.patient_id);

  const nextStatus = value.action === "approve" ? "approved" : "rejected";
  await prescription.update({
    status: nextStatus,
    reviewed_by: actor.id,
    reviewed_at: new Date(),
    title: typeof value.title === "undefined" ? prescription.title : value.title,
    description:
      typeof value.description === "undefined" ? prescription.description : value.description,
    version: (prescription.version || 1) + 1,
  });

  await createNotification({
    user_id: prescription.patient_id,
    type: "prescription_reviewed",
    title: "Prescription reviewed",
    body: `Your prescription was ${nextStatus}`,
    related_id: prescription.id,
    related_type: "prescription",
    action_url: `/prescriptions/${prescription.id}`,
    priority: "high",
  });

  return prescription;
};

module.exports = {
  createPrescription,
  addPrescriptionItem,
  addMedicationSchedule,
  reviewAiPrescription,
};
