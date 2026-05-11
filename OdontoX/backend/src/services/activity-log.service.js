const { ActivityLog } = require("../models");

const createActivityLog = async ({ user_id, action, transaction = null }) => {
  return ActivityLog.create(
    {
      user_id,
      action,
      created_at: new Date(),
    },
    transaction ? { transaction } : undefined
  );
};

module.exports = {
  createActivityLog,
};
