const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getDentists,
  getDentist,
  getMyDentistProfile,
  updateMyDentistProfile,
  getInvitation,
  completeInvitation,
  getDentistPatients,
} = require("./dentist.controller");

const router = express.Router();

router.get("/invitations/:token", getInvitation);
router.post("/invitations/:token/complete", completeInvitation);
router.get("/", authMiddleware, getDentists);
router.get("/me/profile", authMiddleware, roleMiddleware("dentist"), getMyDentistProfile);
router.put("/me/profile", authMiddleware, roleMiddleware("dentist"), updateMyDentistProfile);
router.get("/:userId", authMiddleware, getDentist);
router.get("/:userId/patients", authMiddleware, roleMiddleware("dentist", "admin"), getDentistPatients);

module.exports = router;
