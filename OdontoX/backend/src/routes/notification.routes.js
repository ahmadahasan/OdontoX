const express = require("express");
const authMiddleware = require("../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../middlewares/require-phone.middleware");
const { getNotifications, markNotificationRead } = require("../controllers/notification.controller");

const router = express.Router();

router.get("/notifications", authMiddleware, requirePhoneMiddleware, getNotifications);
router.patch("/notifications/:id/read", authMiddleware, requirePhoneMiddleware, markNotificationRead);

module.exports = router;
