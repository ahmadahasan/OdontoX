const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const profileUpload = require("../../config/profile-multer");
const {
  getProfile,
  getProfilePicture,
  updateProfile,
  updatePassword,
  getPrivacy,
  updatePrivacy,
} = require("./user.controller");

const router = express.Router();

router.get("/profile/picture/:userId", getProfilePicture);
router.get("/profile", authMiddleware, getProfile);
router.get("/profile/picture", authMiddleware, getProfilePicture);
router.put("/profile", authMiddleware, profileUpload.single("profile_picture"), updateProfile);
router.put("/profile/password", authMiddleware, updatePassword);
router.get("/settings/privacy", authMiddleware, getPrivacy);
router.put("/settings/privacy", authMiddleware, updatePrivacy);

module.exports = router;
