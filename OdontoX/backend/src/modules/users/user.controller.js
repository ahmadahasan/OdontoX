const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  updateProfileSchema,
  updatePasswordSchema,
  updatePrivacySchema,
} = require("./user.validation");
const {
  getUserProfile,
  updateUserProfile,
  deleteUserProfilePicture,
  getUserProfilePicturePath,
  updateUserPassword,
  getUserPrivacy,
  updateUserPrivacy,
} = require("./user.service");

const getProfile = asyncHandler(async (req, res) => {
  const data = await getUserProfile({
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Profile fetched successfully",
    data,
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { error, value } = updateProfileSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await updateUserProfile({
    userId: req.user.id,
    ...value,
    profile_picture: req.file ? `uploads/profiles/${req.file.filename}` : undefined,
  });

  res.status(200).json({
    success: true,
    message: "Profile updated successfully",
    data,
  });
});

const getProfilePicture = asyncHandler(async (req, res) => {
  const { absolutePath } = await getUserProfilePicturePath({
    userId: req.params.userId || req.user.id,
  });

  res.sendFile(absolutePath);
});

const deleteProfilePicture = asyncHandler(async (req, res) => {
  const data = await deleteUserProfilePicture({
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Profile picture deleted successfully",
    data,
  });
});

const updatePassword = asyncHandler(async (req, res) => {
  const { error, value } = updatePasswordSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await updateUserPassword({
    userId: req.user.id,
    current_password: value.current_password,
    new_password: value.new_password,
  });

  res.status(200).json({
    success: true,
    message: "Password updated successfully",
    data,
  });
});

const getPrivacy = asyncHandler(async (req, res) => {
  const data = await getUserPrivacy({
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Privacy settings fetched successfully",
    data,
  });
});

const updatePrivacy = asyncHandler(async (req, res) => {
  const { error, value } = updatePrivacySchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await updateUserPrivacy({
    userId: req.user.id,
    ...value,
  });

  res.status(200).json({
    success: true,
    message: "Privacy settings updated successfully",
    data,
  });
});

module.exports = {
  getProfile,
  getProfilePicture,
  updateProfile,
  deleteProfilePicture,
  updatePassword,
  getPrivacy,
  updatePrivacy,
};
