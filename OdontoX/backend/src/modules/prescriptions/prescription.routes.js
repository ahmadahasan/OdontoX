const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getPrescriptions,
  getPrescription,
  createPrescriptionHandler,
  updatePrescriptionStatusHandler,
  addPrescriptionItemHandler,
  updatePrescriptionItemHandler,
  deletePrescriptionItemHandler,
  createMedicationScheduleHandler,
  updateMedicationScheduleHandler,
  deleteMedicationScheduleHandler,
} = require("./prescription.controller");

const router = express.Router();

router.get("/", authMiddleware, getPrescriptions);
router.get("/:id", authMiddleware, getPrescription);
router.post("/", authMiddleware, createPrescriptionHandler);
router.patch("/:id/status", authMiddleware, roleMiddleware("dentist", "admin"), updatePrescriptionStatusHandler);
router.post("/:id/items", authMiddleware, addPrescriptionItemHandler);
router.put("/:id/items/:itemId", authMiddleware, updatePrescriptionItemHandler);
router.delete("/:id/items/:itemId", authMiddleware, deletePrescriptionItemHandler);

router.post("/items/:itemId/schedules", authMiddleware, createMedicationScheduleHandler);
router.put("/items/:itemId/schedules/:scheduleId", authMiddleware, updateMedicationScheduleHandler);
router.delete("/items/:itemId/schedules/:scheduleId", authMiddleware, deleteMedicationScheduleHandler);

module.exports = router;
