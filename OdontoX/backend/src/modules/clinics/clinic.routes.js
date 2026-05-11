const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../../middlewares/require-phone.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getClinics,
  getClinic,
  createClinicHandler,
  updateClinicHandler,
  deleteClinicHandler,
  addClinicPhoneHandler,
  deleteClinicPhoneHandler,
  getClinicDentists,
  getClinicPatients,
} = require("./clinic.controller");

const router = express.Router();

router.use(authMiddleware, requirePhoneMiddleware);
router.get("/", authMiddleware, getClinics);
router.get("/:id", authMiddleware, getClinic);
router.get("/:id/dentists", authMiddleware, getClinicDentists);
router.get("/:id/patients", authMiddleware, getClinicPatients);
router.post("/", authMiddleware, roleMiddleware("admin"), createClinicHandler);
router.put("/:id", authMiddleware, roleMiddleware("admin"), updateClinicHandler);
router.delete("/:id", authMiddleware, roleMiddleware("admin"), deleteClinicHandler);
router.post("/:id/phones", authMiddleware, roleMiddleware("admin"), addClinicPhoneHandler);
router.delete("/:id/phones/:phoneId", authMiddleware, roleMiddleware("admin"), deleteClinicPhoneHandler);

module.exports = router;
