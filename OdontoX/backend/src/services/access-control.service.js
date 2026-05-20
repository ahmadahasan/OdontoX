const ApiError = require("../utils/ApiError");
const { ChatSession, Dentist, Patient, Xray, User, Role } = require("../models");

const getUserContext = async (userId) => {
  const user = await User.findByPk(userId, {
    include: [
      { model: Role, as: "role" },
      { model: Dentist, as: "dentist_profile" },
      { model: Patient, as: "patient_profile" },
    ],
  });

  if (!user || !user.is_active) {
    throw new ApiError(401, "User not found or inactive");
  }

  return {
    id: Number(user.id),
    role: user.role?.name,
    phone: user.phone,
    clinic_id: user.dentist_profile?.clinic_id || user.patient_profile?.clinic_id || null,
    dentist_id: user.dentist_profile ? Number(user.dentist_profile.user_id) : null,
    patient_id: user.patient_profile ? Number(user.patient_profile.user_id) : null,
    full_name: user.full_name,
    email: user.email,
  };
};

const assertPhoneCompleted = async (userId) => {
  const context = await getUserContext(userId);
  if (!context.phone) {
    throw new ApiError(
      403,
      "Phone number is required before using this feature. Please complete your profile."
    );
  }
  return context;
};

const assertCanAccessPatient = async (actor, patientId) => {
  if (actor.role === "admin") {
    return true;
  }

  if (actor.role === "patient" && Number(actor.id) === Number(patientId)) {
    return true;
  }

  if (actor.role === "dentist") {
    const patient = await Patient.findByPk(patientId);
    if (!patient || !patient.clinic_id || Number(patient.clinic_id) !== Number(actor.clinic_id)) {
      throw new ApiError(403, "Forbidden: patient is outside your clinic");
    }
    return true;
  }

  throw new ApiError(403, "Forbidden");
};

const assertCanAccessSession = async (actor, sessionId) => {
  const session = await ChatSession.findByPk(sessionId);

  if (!session) {
    throw new ApiError(404, "Session not found");
  }

  const isDoctorPrivateAiSession =
    session.type === "ai" &&
    session.dentist_id &&
    !session.patient_id &&
    !session.clinic_id;

  if (isDoctorPrivateAiSession) {
    if (actor.role === "dentist" && Number(session.dentist_id) === Number(actor.id)) {
      return session;
    }
    throw new ApiError(403, "Forbidden: doctor AI chat is private to the owning dentist");
  }

  if (actor.role === "admin") {
    return session;
  }

  if (actor.role === "patient" && Number(session.patient_id) === Number(actor.id)) {
    return session;
  }

  if (actor.role === "dentist") {
    if (session.clinic_id && Number(session.clinic_id) === Number(actor.clinic_id)) {
      return session;
    }
    if (session.dentist_id && Number(session.dentist_id) === Number(actor.id)) {
      return session;
    }
  }

  throw new ApiError(403, "Forbidden: you do not belong to this session");
};

const assertCanAccessXray = async (actor, xrayId) => {
  const xray = await Xray.findByPk(xrayId);
  if (!xray) {
    throw new ApiError(404, "X-ray not found");
  }

  await assertCanAccessPatient(actor, xray.patient_id);
  return xray;
};

module.exports = {
  getUserContext,
  assertPhoneCompleted,
  assertCanAccessPatient,
  assertCanAccessSession,
  assertCanAccessXray,
};
