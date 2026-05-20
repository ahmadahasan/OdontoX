const Joi = require("joi");
const ApiError = require("../utils/ApiError");
const { generateToken } = require("../utils/token");
const { Role, User } = require("../models");

const googleSchema = Joi.object({
  id_token: Joi.string().trim().required(),
});

const completeProfileSchema = Joi.object({
  phone: Joi.string().trim().min(7).max(20).required(),
});

const getGoogleClient = () => {
  let OAuth2Client;
  try {
    ({ OAuth2Client } = require("google-auth-library"));
  } catch (error) {
    throw new ApiError(
      500,
      "google-auth-library is not installed. Add the dependency before using Google auth."
    );
  }

  return new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
};

const verifyGoogleIdToken = async (idToken) => {
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new ApiError(500, "GOOGLE_CLIENT_ID is not configured");
  }

  const client = getGoogleClient();
  const ticket = await client.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();
  if (!payload?.email || !payload?.sub || !payload?.name) {
    throw new ApiError(401, "Invalid Google token payload");
  }

  return {
    email: payload.email,
    name: payload.name,
    sub: payload.sub,
  };
};

const getPatientRoleId = async () => {
  const role = await Role.findOne({ where: { name: "patient" } });
  if (!role) {
    throw new ApiError(500, "Patient role not found");
  }
  return role.id;
};

const requirePatientRole = (roleName) => {
  if (String(roleName || "").trim().toLowerCase() !== "patient") {
    throw new ApiError(403, "Google sign-in is only available for patient accounts");
  }
};

const formatAuthResponse = (user, roleName) => ({
  token: generateToken({
    user_id: user.id,
    role: roleName,
  }),
  user: {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: roleName,
    phone: user.phone,
    requires_phone_setup: !user.phone,
  },
});

const authenticateWithGoogle = async (payload) => {
  const { error, value } = googleSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const { email, name, sub } = await verifyGoogleIdToken(value.id_token);
  const patientRoleId = await getPatientRoleId();

  let user = await User.findOne({
    where: {
      oauth_subject: sub,
    },
    include: [{ model: Role, as: "role" }],
  });

  if (!user) {
    user = await User.findOne({
      where: { email },
      include: [{ model: Role, as: "role" }],
    });
  }

  if (user) {
    requirePatientRole(user.role?.name);

    if (!user.oauth_subject || user.oauth_subject !== sub || user.oauth_provider !== "google") {
      await user.update({
        oauth_provider: "google",
        oauth_subject: sub,
      });
      await user.reload({ include: [{ model: Role, as: "role" }] });
    }

    return formatAuthResponse(user, user.role.name);
  }

  const createdUser = await User.create({
    full_name: name,
    email,
    phone: null,
    role_id: patientRoleId,
    oauth_provider: "google",
    oauth_subject: sub,
    password_hash: null,
    is_active: true,
  });

  const createdWithRole = await User.findByPk(createdUser.id, {
    include: [{ model: Role, as: "role" }],
  });

  return formatAuthResponse(createdWithRole, createdWithRole.role.name);
};

const completeProfile = async ({ userId, payload }) => {
  const { error, value } = completeProfileSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const existingUser = await User.findOne({
    where: {
      phone: value.phone,
    },
  });

  if (existingUser && Number(existingUser.id) !== Number(userId)) {
    throw new ApiError(400, "Phone already exists");
  }

  const user = await User.findByPk(userId, {
    include: [{ model: Role, as: "role" }],
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  await user.update({ phone: value.phone });
  return formatAuthResponse(user, user.role.name);
};

module.exports = {
  authenticateWithGoogle,
  completeProfile,
};
