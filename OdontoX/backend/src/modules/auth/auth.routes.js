const express = require("express");
const {
  register,
  registerDoctorByAdmin,
  legacyLogin,
  loginPatient,
  loginDentist,
  loginAdmin,
  requestPatientPasswordReset,
  verifyPatientPasswordReset,
  completePatientPasswordReset,
  requestDentistPasswordReset,
  verifyDentistPasswordReset,
  completeDentistPasswordReset,
  requestAdminPasswordReset,
  verifyAdminPasswordReset,
  completeAdminPasswordReset,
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
router.post("/patient/login", loginPatient);
router.post("/patient/password-reset/request", requestPatientPasswordReset);
router.post("/patient/password-reset/verify", verifyPatientPasswordReset);
router.post("/patient/password-reset/complete", completePatientPasswordReset);
router.post("/dentist/login", loginDentist);
router.post("/dentist/password-reset/request", requestDentistPasswordReset);
router.post("/dentist/password-reset/verify", verifyDentistPasswordReset);
router.post("/dentist/password-reset/complete", completeDentistPasswordReset);
router.post("/admin/login", loginAdmin);
router.post("/admin/password-reset/request", requestAdminPasswordReset);
router.post("/admin/password-reset/verify", verifyAdminPasswordReset);
router.post("/admin/password-reset/complete", completeAdminPasswordReset);
router.post("/login", legacyLogin);
router.get("/me", authMiddleware, me);

module.exports = router;
