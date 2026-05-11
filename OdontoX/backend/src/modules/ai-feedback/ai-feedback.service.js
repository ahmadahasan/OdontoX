const Joi = require("joi");
const ApiError = require("../../utils/ApiError");
const { AiFeedback, AiRun, User, Xray } = require("../../models");
const {
  assertCanAccessPatient,
  getUserContext,
} = require("../../services/access-control.service");
const { createActivityLog } = require("../../services/activity-log.service");

const createSchema = Joi.object({
  run_id: Joi.number().integer().positive().required(),
  rating: Joi.number().integer().min(1).max(5).required(),
});

const mapFeedback = (feedback) => ({
  id: Number(feedback.id),
  run_id: feedback.run_id ? Number(feedback.run_id) : null,
  user_id: feedback.user_id ? Number(feedback.user_id) : null,
  rating: feedback.rating,
  run: feedback.run
    ? {
        id: Number(feedback.run.id),
        xray_id: feedback.run.xray_id ? Number(feedback.run.xray_id) : null,
        status: feedback.run.status,
        model_version: feedback.run.model_version,
      }
    : null,
  user: feedback.user
    ? {
        id: Number(feedback.user.id),
        full_name: feedback.user.full_name,
        email: feedback.user.email,
      }
    : null,
});

const getRunForActor = async ({ actor, runId }) => {
  const run = await AiRun.findByPk(runId, {
    include: [{ model: Xray, as: "xray", required: false }],
  });

  if (!run || !run.xray) {
    throw new ApiError(404, "AI run not found");
  }

  await assertCanAccessPatient(actor, run.xray.patient_id);
  return run;
};

const listAiFeedback = async ({ actorId }) => {
  const actor = await getUserContext(actorId);
  const where = actor.role === "admin" ? {} : { user_id: actor.id };

  const entries = await AiFeedback.findAll({
    where,
    include: [
      { model: AiRun, as: "run", required: false },
      { model: User, as: "user", required: false, attributes: ["id", "full_name", "email"] },
    ],
    order: [["id", "DESC"]],
  });

  return entries.map(mapFeedback);
};

const getAiFeedbackById = async ({ actorId, feedbackId }) => {
  const actor = await getUserContext(actorId);
  const feedback = await AiFeedback.findByPk(feedbackId, {
    include: [
      { model: AiRun, as: "run", required: false, include: [{ model: Xray, as: "xray", required: false }] },
      { model: User, as: "user", required: false, attributes: ["id", "full_name", "email"] },
    ],
  });

  if (!feedback) {
    throw new ApiError(404, "AI feedback not found");
  }

  if (actor.role !== "admin") {
    if (Number(feedback.user_id) !== Number(actor.id)) {
      if (!feedback.run?.xray) {
        throw new ApiError(404, "AI feedback not found");
      }
      await assertCanAccessPatient(actor, feedback.run.xray.patient_id);
    }
  }

  return mapFeedback(feedback);
};

const createAiFeedback = async ({ actorId, payload }) => {
  const { error, value } = createSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  await getRunForActor({ actor, runId: value.run_id });

  const entry = await AiFeedback.create({
    run_id: value.run_id,
    user_id: actor.id,
    rating: value.rating,
  });

  await createActivityLog({
    user_id: actor.id,
    action: `Submitted AI feedback for run ${value.run_id}`,
  });

  return getAiFeedbackById({
    actorId,
    feedbackId: entry.id,
  });
};

module.exports = {
  listAiFeedback,
  getAiFeedbackById,
  createAiFeedback,
};
