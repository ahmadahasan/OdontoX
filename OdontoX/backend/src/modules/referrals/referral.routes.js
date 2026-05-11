const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getReferrals,
  getReferral,
  createReferralHandler,
} = require("./referral.controller");

const router = express.Router();

router.get("/", authMiddleware, getReferrals);
router.get("/:id", authMiddleware, getReferral);
router.post("/", authMiddleware, roleMiddleware("dentist", "admin"), createReferralHandler);

module.exports = router;
