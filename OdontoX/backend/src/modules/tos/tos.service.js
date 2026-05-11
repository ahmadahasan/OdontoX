const Joi = require("joi");
const ApiError = require("../../utils/ApiError");
const { TosAcceptance, User } = require("../../models");
const { createActivityLog } = require("../../services/activity-log.service");

const acceptSchema = Joi.object({
  accepted: Joi.boolean().valid(true).required(),
});

const mapAcceptance = (entry) => ({
  id: Number(entry.id),
  user_id: entry.user_id ? Number(entry.user_id) : null,
  accepted: Boolean(entry.accepted),
  accepted_at: entry.accepted_at,
  user: entry.user
    ? {
        id: Number(entry.user.id),
        full_name: entry.user.full_name,
        email: entry.user.email,
      }
    : null,
});

const listTosAcceptances = async ({ actor, userId = null }) => {
  const targetUserId =
    actor.role === "admin" && userId ? Number(userId) : Number(actor.id);

  if (actor.role !== "admin" && Number(targetUserId) !== Number(actor.id)) {
    throw new ApiError(403, "Forbidden");
  }

  const entries = await TosAcceptance.findAll({
    where: { user_id: targetUserId },
    include: [{ model: User, as: "user", required: false, attributes: ["id", "full_name", "email"] }],
    order: [
      ["accepted_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  return entries.map(mapAcceptance);
};

const acceptTos = async ({ actor, payload }) => {
  const { error } = acceptSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const entry = await TosAcceptance.create({
    user_id: actor.id,
    accepted: true,
    accepted_at: new Date(),
  });

  await createActivityLog({
    user_id: actor.id,
    action: "Accepted terms of service",
  });

  return mapAcceptance(entry);
};

module.exports = {
  listTosAcceptances,
  acceptTos,
};
