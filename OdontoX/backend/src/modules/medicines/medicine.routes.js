const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getMedicines,
  getMedicine,
  createMedicineHandler,
  updateMedicineHandler,
  deleteMedicineHandler,
} = require("./medicine.controller");

const router = express.Router();

router.get("/", authMiddleware, getMedicines);
router.get("/:id", authMiddleware, getMedicine);
router.post("/", authMiddleware, roleMiddleware("admin"), createMedicineHandler);
router.put("/:id", authMiddleware, roleMiddleware("admin"), updateMedicineHandler);
router.delete("/:id", authMiddleware, roleMiddleware("admin"), deleteMedicineHandler);

module.exports = router;
