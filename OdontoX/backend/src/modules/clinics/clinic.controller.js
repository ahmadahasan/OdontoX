const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listClinics,
  getClinicById,
  createClinic,
  updateClinic,
  deleteClinic,
  addClinicPhone,
  deleteClinicPhone,
  listClinicDentists,
  listClinicPatients,
} = require("./clinic.service");

const getClinics = asyncHandler(async (req, res) => {
  const data = await listClinics();
  res.status(200).json({ success: true, message: "Clinics fetched successfully", data });
});

const getClinic = asyncHandler(async (req, res) => {
  const data = await getClinicById(req.params.id);
  res.status(200).json({ success: true, message: "Clinic fetched successfully", data });
});

const createClinicHandler = asyncHandler(async (req, res) => {
  const {
    name,
    phones = [],
    linkedin_url,
    facebook_url,
    instagram_url,
    address_label,
    latitude,
    longitude,
    google_place_id,
  } = req.body;
  if (!name) {
    throw new ApiError(400, "Clinic name is required");
  }
  const data = await createClinic({
    name,
    phones: Array.isArray(phones) ? phones : [],
    linkedin_url,
    facebook_url,
    instagram_url,
    address_label,
    latitude,
    longitude,
    google_place_id,
  });
  res.status(201).json({ success: true, message: "Clinic created successfully", data });
});

const updateClinicHandler = asyncHandler(async (req, res) => {
  const {
    name,
    linkedin_url,
    facebook_url,
    instagram_url,
    address_label,
    latitude,
    longitude,
    google_place_id,
  } = req.body;
  if (!name) {
    throw new ApiError(400, "Clinic name is required");
  }
  const data = await updateClinic({
    clinicId: req.params.id,
    name,
    linkedin_url,
    facebook_url,
    instagram_url,
    address_label,
    latitude,
    longitude,
    google_place_id,
  });
  res.status(200).json({ success: true, message: "Clinic updated successfully", data });
});

const deleteClinicHandler = asyncHandler(async (req, res) => {
  const data = await deleteClinic(req.params.id);
  res.status(200).json({ success: true, message: "Clinic deleted successfully", data });
});

const addClinicPhoneHandler = asyncHandler(async (req, res) => {
  const { phone } = req.body;
  if (!phone) {
    throw new ApiError(400, "Phone is required");
  }
  const data = await addClinicPhone({ clinicId: req.params.id, phone });
  res.status(201).json({ success: true, message: "Clinic phone added successfully", data });
});

const deleteClinicPhoneHandler = asyncHandler(async (req, res) => {
  const data = await deleteClinicPhone({
    clinicId: req.params.id,
    phoneId: req.params.phoneId,
  });
  res.status(200).json({ success: true, message: "Clinic phone deleted successfully", data });
});

const getClinicDentists = asyncHandler(async (req, res) => {
  const data = await listClinicDentists(req.params.id);
  res.status(200).json({ success: true, message: "Clinic dentists fetched successfully", data });
});

const getClinicPatients = asyncHandler(async (req, res) => {
  const data = await listClinicPatients(req.params.id);
  res.status(200).json({ success: true, message: "Clinic patients fetched successfully", data });
});

module.exports = {
  getClinics,
  getClinic,
  createClinicHandler,
  updateClinicHandler,
  deleteClinicHandler,
  addClinicPhoneHandler,
  deleteClinicPhoneHandler,
  getClinicDentists,
  getClinicPatients,
};
