const express = require("express");
const {
  register,
  registerDoctorByAdmin,
  login,
  me,
} = require("./auth.controller");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");

const router = express.Router();

router.post("/register", register);
router.post(
  "/doctors",
  authMiddleware,
  roleMiddleware("admin"),
  registerDoctorByAdmin
);
router.post("/login", login);
router.get("/me", authMiddleware, me);

module.exports = router;
