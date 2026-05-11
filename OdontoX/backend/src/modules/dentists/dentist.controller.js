const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listDentists,
  getDentistByUserId,
  getDentistInvitation,
  completeDentistInvitation,
  updateDentistProfile,
  listDentistPatients,
} = require("./dentist.service");

const getDentists = asyncHandler(async (req, res) => {
  const data = await listDentists();
  res.status(200).json({ success: true, message: "Dentists fetched successfully", data });
});

const getDentist = asyncHandler(async (req, res) => {
  const data = await getDentistByUserId(req.params.userId);
  res.status(200).json({ success: true, message: "Dentist fetched successfully", data });
});

const getMyDentistProfile = asyncHandler(async (req, res) => {
  const data = await getDentistByUserId(req.user.id);
  res.status(200).json({ success: true, message: "Dentist profile fetched successfully", data });
});

const updateMyDentistProfile = asyncHandler(async (req, res) => {
  const { full_name, phone, clinic_id, specialization, bio, linkedin_url, facebook_url, instagram_url } = req.body;
  if (!full_name || !phone) {
    throw new ApiError(400, "full_name and phone are required");
  }
  const data = await updateDentistProfile({
    userId: req.user.id,
    full_name,
    phone,
    clinic_id,
    specialization,
    bio,
    linkedin_url,
    facebook_url,
    instagram_url,
  });
  res.status(200).json({ success: true, message: "Dentist profile updated successfully", data });
});

const getInvitation = asyncHandler(async (req, res) => {
  const data = await getDentistInvitation(req.params.token);
  res.status(200).json({ success: true, message: "Dentist invitation fetched successfully", data });
});

const completeInvitation = asyncHandler(async (req, res) => {
  const data = await completeDentistInvitation({
    token: req.params.token,
    phone: req.body.phone,
    password: req.body.password,
    specialization: req.body.specialization,
    bio: req.body.bio,
    linkedin_url: req.body.linkedin_url,
    facebook_url: req.body.facebook_url,
    instagram_url: req.body.instagram_url,
  });
  res.status(200).json({ success: true, message: "Dentist profile completed successfully", data });
});

const getDentistPatients = asyncHandler(async (req, res) => {
  const data = await listDentistPatients(req.params.userId);
  res.status(200).json({ success: true, message: "Dentist patients fetched successfully", data });
});

module.exports = {
  getDentists,
  getDentist,
  getMyDentistProfile,
  updateMyDentistProfile,
  getInvitation,
  completeInvitation,
  getDentistPatients,
};
