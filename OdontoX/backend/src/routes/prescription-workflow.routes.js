const express = require("express");
const authMiddleware = require("../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../middlewares/require-phone.middleware");
const {
  createPrescriptionHandler,
  addPrescriptionItemHandler,
  addMedicationScheduleHandler,
  reviewAiPrescriptionHandler,
} = require("../controllers/prescription-workflow.controller");

const router = express.Router();

router.post("/prescriptions", authMiddleware, requirePhoneMiddleware, createPrescriptionHandler);
router.post("/prescriptions/:id/items", authMiddleware, requirePhoneMiddleware, addPrescriptionItemHandler);
router.post("/prescription-items/:id/schedule", authMiddleware, requirePhoneMiddleware, addMedicationScheduleHandler);
router.post("/prescriptions/:id/review", authMiddleware, requirePhoneMiddleware, reviewAiPrescriptionHandler);

module.exports = router;
