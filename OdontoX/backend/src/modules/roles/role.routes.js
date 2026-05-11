const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const { getRoles, getRole } = require("./role.controller");

const router = express.Router();

router.get("/", authMiddleware, roleMiddleware("admin"), getRoles);
router.get("/:id", authMiddleware, roleMiddleware("admin"), getRole);

module.exports = router;
