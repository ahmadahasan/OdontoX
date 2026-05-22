const ApiError = require("../../utils/ApiError");
const { Clinic, ClinicPhone, Dentist, Patient, User } = require("../../models");
const { emptyAggregate, getClinicRatingAggregates } = require("../../services/rating-aggregates.service");
const { normalizeLocationFields } = require("../../utils/location");

const toCoordinate = (value) => (value === null || typeof value === "undefined" ? null : Number(value));

const mapClinic = (clinic, rating = emptyAggregate()) => ({
  id: Number(clinic.id),
  name: clinic.name,
  linkedin_url: clinic.linkedin_url,
  facebook_url: clinic.facebook_url,
  instagram_url: clinic.instagram_url,
  address_label: clinic.address_label || null,
  latitude: toCoordinate(clinic.latitude),
  longitude: toCoordinate(clinic.longitude),
  google_place_id: clinic.google_place_id || null,
  rating_average: rating.rating_average,
  rating_count: rating.rating_count,
  created_at: clinic.created_at,
  phones: (clinic.phones || []).map((phone) => ({
    id: Number(phone.id),
    clinic_id: Number(phone.clinic_id),
    phone: phone.phone,
  })),
});

const getClinicRecord = async (clinicId) => {
  const clinic = await Clinic.findByPk(clinicId, {
    include: [{ model: ClinicPhone, as: "phones", required: false }],
    order: [[{ model: ClinicPhone, as: "phones" }, "id", "ASC"]],
  });

  if (!clinic) {
    throw new ApiError(404, "Clinic not found");
  }

  return clinic;
};

const listClinics = async () => {
  const clinics = await Clinic.findAll({
    include: [{ model: ClinicPhone, as: "phones", required: false }],
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
      [{ model: ClinicPhone, as: "phones" }, "id", "ASC"],
    ],
  });

  const ratings = await getClinicRatingAggregates(clinics.map((clinic) => clinic.id));
  return clinics.map((clinic) => mapClinic(clinic, ratings.get(Number(clinic.id))));
};

const getClinicById = async (clinicId) => {
  const clinic = await getClinicRecord(clinicId);
  const ratings = await getClinicRatingAggregates([clinic.id]);
  return mapClinic(clinic, ratings.get(Number(clinic.id)));
};

const createClinic = async ({
  name,
  phones = [],
  linkedin_url = null,
  facebook_url = null,
  instagram_url = null,
  ...locationPayload
}) => {
  const location = normalizeLocationFields(locationPayload);
  const clinic = await Clinic.create({
    name,
    linkedin_url: linkedin_url || null,
    facebook_url: facebook_url || null,
    instagram_url: instagram_url || null,
    ...location,
    created_at: new Date(),
  });

  if (phones.length > 0) {
    await ClinicPhone.bulkCreate(
      phones.map((phone) => ({
        clinic_id: clinic.id,
        phone,
      }))
    );
  }

  return getClinicById(clinic.id);
};

const updateClinic = async ({ clinicId, name, linkedin_url, facebook_url, instagram_url, ...locationPayload }) => {
  const clinic = await getClinicRecord(clinicId);
  const location = normalizeLocationFields(locationPayload);
  await clinic.update({
    name,
    linkedin_url: typeof linkedin_url === "undefined" ? clinic.linkedin_url : linkedin_url || null,
    facebook_url: typeof facebook_url === "undefined" ? clinic.facebook_url : facebook_url || null,
    instagram_url: typeof instagram_url === "undefined" ? clinic.instagram_url : instagram_url || null,
    ...location,
  });
  return getClinicById(clinicId);
};

const deleteClinic = async (clinicId) => {
  const clinic = await getClinicRecord(clinicId);
  await clinic.destroy();
  return { id: Number(clinicId), deleted: true };
};

const addClinicPhone = async ({ clinicId, phone }) => {
  await getClinicRecord(clinicId);

  const clinicPhone = await ClinicPhone.create({
    clinic_id: clinicId,
    phone,
  });

  return {
    id: Number(clinicPhone.id),
    clinic_id: Number(clinicPhone.clinic_id),
    phone: clinicPhone.phone,
  };
};

const deleteClinicPhone = async ({ clinicId, phoneId }) => {
  await getClinicRecord(clinicId);

  const clinicPhone = await ClinicPhone.findOne({
    where: { id: phoneId, clinic_id: clinicId },
  });

  if (!clinicPhone) {
    throw new ApiError(404, "Clinic phone not found");
  }

  await clinicPhone.destroy();

  return {
    id: Number(phoneId),
    deleted: true,
  };
};

const listClinicDentists = async (clinicId) => {
  const clinic = await getClinicRecord(clinicId);

  const dentists = await Dentist.findAll({
    where: { clinic_id: clinicId },
    include: [{ model: User, as: "user" }],
    order: [[{ model: User, as: "user" }, "full_name", "ASC"]],
  });

  return dentists.map((dentist) => ({
    user_id: Number(dentist.user_id),
    clinic_id: dentist.clinic_id ? Number(dentist.clinic_id) : null,
    license_number: dentist.license_number,
    specialization: dentist.specialization,
    bio: dentist.bio,
    linkedin_url: dentist.linkedin_url,
    facebook_url: dentist.facebook_url,
    instagram_url: dentist.instagram_url,
    address_label: clinic.address_label || null,
    latitude: toCoordinate(clinic.latitude),
    longitude: toCoordinate(clinic.longitude),
    google_place_id: clinic.google_place_id || null,
    invitation_sent_at: dentist.invitation_sent_at,
    onboarding_completed_at: dentist.onboarding_completed_at,
    full_name: dentist.user?.full_name || null,
    email: dentist.user?.email || null,
    phone: dentist.user?.phone || null,
  }));
};

const listClinicPatients = async (clinicId) => {
  await getClinicRecord(clinicId);

  const patients = await Patient.findAll({
    where: { clinic_id: clinicId },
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
  listClinics,
  getClinicById,
  createClinic,
  updateClinic,
  deleteClinic,
  addClinicPhone,
  deleteClinicPhone,
  listClinicDentists,
  listClinicPatients,
};
