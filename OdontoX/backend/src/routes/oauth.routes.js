const express = require("express");
const authMiddleware = require("../middlewares/auth.middleware");
const { googleAuth, completeUserProfile } = require("../controllers/auth-google.controller");

const router = express.Router();

router.post("/auth/google", googleAuth);
router.post("/users/complete-profile", authMiddleware, completeUserProfile);

module.exports = router;
