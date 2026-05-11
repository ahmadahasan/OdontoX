const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getTreatmentPlans,
  getTreatmentPlan,
  createTreatmentPlanHandler,
  updateTreatmentPlanHandler,
  deleteTreatmentPlanHandler,
  addMedicationHandler,
  updateMedicationHandler,
  deleteMedicationHandler,
} = require("./treatment-plan.controller");

const router = express.Router();

router.get("/", authMiddleware, getTreatmentPlans);
router.get("/:id", authMiddleware, getTreatmentPlan);
router.post("/", authMiddleware, roleMiddleware("dentist", "admin"), createTreatmentPlanHandler);
router.put("/:id", authMiddleware, roleMiddleware("dentist", "admin"), updateTreatmentPlanHandler);
router.delete("/:id", authMiddleware, roleMiddleware("dentist", "admin"), deleteTreatmentPlanHandler);
router.post("/:id/medications", authMiddleware, roleMiddleware("dentist", "admin"), addMedicationHandler);
router.put("/:id/medications/:medicationId", authMiddleware, roleMiddleware("dentist", "admin"), updateMedicationHandler);
router.delete("/:id/medications/:medicationId", authMiddleware, roleMiddleware("dentist", "admin"), deleteMedicationHandler);

module.exports = router;
