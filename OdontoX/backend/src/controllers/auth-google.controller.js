const asyncHandler = require("../utils/asyncHandler");
const { authenticateWithGoogle, completeProfile } = require("../services/google-auth.service");

const googleAuth = asyncHandler(async (req, res) => {
  const data = await authenticateWithGoogle(req.body);
  res.status(200).json(data);
});

const completeUserProfile = asyncHandler(async (req, res) => {
  const data = await completeProfile({
    userId: req.user.id,
    payload: req.body,
  });
  res.status(200).json(data);
});

module.exports = {
  googleAuth,
  completeUserProfile,
};
