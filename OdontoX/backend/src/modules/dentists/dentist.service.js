const ApiError = require("../../utils/ApiError");
const crypto = require("crypto");
const { Clinic, Dentist, Patient, User } = require("../../models");
const { emptyAggregate, getDoctorRatingAggregates } = require("../../services/rating-aggregates.service");
const { hashPassword } = require("../../utils/hash");
const { generateToken } = require("../../utils/token");

const toCoordinate = (value) => (value === null || typeof value === "undefined" ? null : Number(value));
const dentistLocation = (dentist) => {
  const source = dentist.clinic_id && dentist.clinic ? dentist.clinic : dentist;
  return {
    address_label: source.address_label || null,
    latitude: toCoordinate(source.latitude),
    longitude: toCoordinate(source.longitude),
    google_place_id: source.google_place_id || null,
  };
};

const mapDentist = (dentist, rating = emptyAggregate()) => {
  const location = dentistLocation(dentist);
  return {
    user_id: Number(dentist.user_id),
    clinic_id: dentist.clinic_id ? Number(dentist.clinic_id) : null,
    license_number: dentist.license_number,
    specialization: dentist.specialization,
    bio: dentist.bio,
    linkedin_url: dentist.linkedin_url,
    facebook_url: dentist.facebook_url,
    instagram_url: dentist.instagram_url,
    ...location,
    rating_average: rating.rating_average,
    rating_count: rating.rating_count,
    invitation_sent_at: dentist.invitation_sent_at,
    onboarding_completed_at: dentist.onboarding_completed_at,
    clinic_name: dentist.clinic?.name || null,
    full_name: dentist.user?.full_name || null,
    email: dentist.user?.email || null,
    phone: dentist.user?.phone || null,
    created_at: dentist.user?.created_at || null,
    updated_at: dentist.user?.updated_at || null,
  };
};

const hashInviteToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const findInvitation = async (token) => {
  if (!token) {
    throw new ApiError(400, "Invitation token is required");
  }

  const dentist = await Dentist.findOne({
    where: { invitation_token_hash: hashInviteToken(token) },
    include: [
      { model: User, as: "user" },
      { model: Clinic, as: "clinic", required: false },
    ],
  });

  if (!dentist) {
    throw new ApiError(404, "Invitation not found or already used");
  }

  return dentist;
};

const getDentistInvitation = async (token) => {
  const dentist = await findInvitation(token);
  return {
    full_name: dentist.user.full_name,
    email: dentist.user.email,
    phone: dentist.user.phone,
    clinic_id: dentist.clinic_id ? Number(dentist.clinic_id) : null,
    clinic_name: dentist.clinic?.name || null,
    license_number: dentist.license_number,
    specialization: dentist.specialization,
    bio: dentist.bio,
    linkedin_url: dentist.linkedin_url,
    facebook_url: dentist.facebook_url,
    instagram_url: dentist.instagram_url,
    completed: Boolean(dentist.onboarding_completed_at),
  };
};

const completeDentistInvitation = async ({
  token,
  phone,
  password,
  specialization,
  bio = null,
  linkedin_url = null,
  facebook_url = null,
  instagram_url = null,
}) => {
  if (!phone || !password || !specialization) {
    throw new ApiError(400, "phone, password, and specialization are required");
  }

  const dentist = await findInvitation(token);
  if (dentist.onboarding_completed_at || dentist.user.password_hash) {
    throw new ApiError(400, "Invitation has already been completed");
  }

  const existingPhone = await User.findOne({ where: { phone } });
  if (existingPhone && Number(existingPhone.id) !== Number(dentist.user_id)) {
    throw new ApiError(400, "Phone already exists");
  }

  await dentist.user.update({
    phone,
    password_hash: await hashPassword(password),
    updated_at: new Date(),
  });

  await dentist.update({
    specialization,
    bio,
    linkedin_url: linkedin_url || null,
    facebook_url: facebook_url || null,
    instagram_url: instagram_url || null,
    invitation_token_hash: null,
    onboarding_completed_at: new Date(),
  });

  const tokenPayload = generateToken({
    id: dentist.user.id,
    email: dentist.user.email,
    role: "dentist",
  });

  return {
    user: {
      id: Number(dentist.user.id),
      full_name: dentist.user.full_name,
      email: dentist.user.email,
      phone,
      role: "dentist",
      requires_phone_setup: false,
    },
    token: tokenPayload,
  };
};

const getDentistRecord = async (userId) => {
  const dentist = await Dentist.findByPk(userId, {
    include: [
      { model: User, as: "user" },
      { model: Clinic, as: "clinic", required: false },
    ],
  });

  if (!dentist) {
    throw new ApiError(404, "Dentist not found");
  }

  return dentist;
};

const listDentists = async () => {
  const dentists = await Dentist.findAll({
    include: [
      { model: User, as: "user" },
      { model: Clinic, as: "clinic", required: false },
    ],
    order: [[{ model: User, as: "user" }, "full_name", "ASC"]],
  });

  const ratings = await getDoctorRatingAggregates(dentists.map((dentist) => dentist.user_id));
  return dentists.map((dentist) => mapDentist(dentist, ratings.get(Number(dentist.user_id))));
};

const getDentistByUserId = async (userId) => {
  const dentist = await getDentistRecord(userId);
  const ratings = await getDoctorRatingAggregates([dentist.user_id]);
  return mapDentist(dentist, ratings.get(Number(dentist.user_id)));
};

const updateDentistProfile = async ({
  userId,
  full_name,
  phone,
  clinic_id = null,
  specialization = null,
  bio = null,
  linkedin_url = null,
  facebook_url = null,
  instagram_url = null,
}) => {
  const dentist = await getDentistRecord(userId);

  const existingPhone = await User.findOne({ where: { phone } });
  if (existingPhone && Number(existingPhone.id) !== Number(userId)) {
    throw new ApiError(400, "Phone already exists");
  }

  await dentist.user.update({
    full_name,
    phone,
    updated_at: new Date(),
  });

  await dentist.update({
    clinic_id,
    specialization,
    bio,
    linkedin_url,
    facebook_url,
    instagram_url,
  });

  return getDentistByUserId(userId);
};

const listDentistPatients = async (userId) => {
  const dentist = await getDentistRecord(userId);

  if (!dentist.clinic_id) {
    return [];
  }

  const patients = await Patient.findAll({
    where: { clinic_id: dentist.clinic_id },
    include: [{ model: User, as: "user" }],
    order: [[{ model: User, as: "user" }, "full_name", "ASC"]],
  });

  return patients.map((patient) => ({
    user_id: Number(patient.user_id),
    clinic_id: patient.clinic_id ? Number(patient.clinic_id) : null,
    assigned_at: patient.assigned_at,
    full_name: patient.user?.full_name || null,
    email: patient.user?.email || null,
    phone: patient.user?.phone || null,
  }));
};

module.exports = {
  listDentists,
  getDentistByUserId,
  getDentistInvitation,
  completeDentistInvitation,
  updateDentistProfile,
  listDentistPatients,
};
