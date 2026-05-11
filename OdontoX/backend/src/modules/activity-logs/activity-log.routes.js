const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const { getActivityLogs, getActivityLog } = require("./activity-log.controller");

const router = express.Router();

router.get("/", authMiddleware, getActivityLogs);
router.get("/:id", authMiddleware, getActivityLog);

module.exports = router;
