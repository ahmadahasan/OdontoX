const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const { listReferrals, getReferralById, createReferral } = require("./referral.service");

const getReferrals = asyncHandler(async (req, res) => {
  const data = await listReferrals(req.user);
  res.status(200).json({ success: true, message: "Referrals fetched successfully", data });
});

const getReferral = asyncHandler(async (req, res) => {
  const data = await getReferralById({ referralId: req.params.id, user: req.user });
  res.status(200).json({ success: true, message: "Referral fetched successfully", data });
});

const createReferralHandler = asyncHandler(async (req, res) => {
  const { xray_id, to_specialist_email, note } = req.body;
  if (!xray_id || !to_specialist_email) {
    throw new ApiError(400, "xray_id and to_specialist_email are required");
  }
  const data = await createReferral({
    xray_id,
    from_dentist_id: req.user.id,
    to_specialist_email,
    note,
  });
  res.status(201).json({ success: true, message: "Referral created successfully", data });
});

module.exports = {
  getReferrals,
  getReferral,
  createReferralHandler,
};
