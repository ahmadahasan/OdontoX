const ApiError = require("../../utils/ApiError");
const { ActivityLog, User } = require("../../models");

const mapActivityLog = (log) => ({
  id: Number(log.id),
  user_id: log.user_id ? Number(log.user_id) : null,
  action: log.action,
  created_at: log.created_at,
  user: log.user
    ? {
        id: Number(log.user.id),
        full_name: log.user.full_name,
        email: log.user.email,
      }
    : null,
});

const listActivityLogs = async ({ actor, query = {} }) => {
  const where = {};

  if (actor.role === "admin") {
    if (query.user_id) {
      where.user_id = query.user_id;
    }
  } else {
    where.user_id = actor.id;
  }

  const logs = await ActivityLog.findAll({
    where,
    include: [{ model: User, as: "user", required: false, attributes: ["id", "full_name", "email"] }],
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  return logs.map(mapActivityLog);
};

const getActivityLogById = async ({ actor, logId }) => {
  const log = await ActivityLog.findByPk(logId, {
    include: [{ model: User, as: "user", required: false, attributes: ["id", "full_name", "email"] }],
  });

  if (!log) {
    throw new ApiError(404, "Activity log not found");
  }

  if (actor.role !== "admin" && Number(log.user_id) !== Number(actor.id)) {
    throw new ApiError(404, "Activity log not found");
  }

  return mapActivityLog(log);
};

module.exports = {
  listActivityLogs,
  getActivityLogById,
};
