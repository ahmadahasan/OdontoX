const { Notification } = require("../models");

const createNotification = async ({
  user_id,
  type,
  title,
  body,
  related_id = null,
  related_type = null,
  action_url = null,
  priority = "medium",
  transaction = null,
}) =>
  Notification.create(
    {
      user_id,
      type,
      title,
      body,
      related_id,
      related_type,
      action_url,
      priority,
      is_read: false,
    },
    { transaction }
  );

module.exports = {
  createNotification,
};
