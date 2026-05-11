const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const { Notification } = require("../models");

const getNotifications = asyncHandler(async (req, res) => {
  const data = await Notification.findAll({
    where: { user_id: req.user.id },
    order: [
      ["is_read", "ASC"],
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  res.status(200).json({ success: true, data });
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOne({
    where: {
      id: req.params.id,
      user_id: req.user.id,
    },
  });

  if (!notification) {
    throw new ApiError(404, "Notification not found");
  }

  await notification.update({ is_read: true });
  res.status(200).json({ success: true, data: notification });
});

module.exports = {
  getNotifications,
  markNotificationRead,
};
