const ApiError = require("../../utils/ApiError");
const { hashPassword, comparePassword } = require("../../utils/hash");
const { generateToken } = require("../../utils/token");
const {
  Dentist,
  Role,
  User,
  UserPrivacy,
  sequelize,
} = require("../../models");

const buildAuthPayload = (user) => ({
  id: Number(user.id),
  full_name: user.full_name,
  email: user.email,
  phone: user.phone,
  requires_phone_setup: !user.phone,
  role: user.role?.name,
});

const normalizeRole = (role) => String(role || "").trim().toLowerCase();

const getRoleByName = async (role, transaction) => {
  const roleRecord = await Role.findOne({
    where: { name: role },
    transaction,
  });

  if (!roleRecord) {
    throw new ApiError(400, "Invalid role");
  }

  return roleRecord;
};

const createUser = async ({
  full_name,
  email,
  phone = null,
  password,
  role,
  acceptedTerms = false,
  transaction: existingTransaction = null,
}) => {
  if (!full_name || !email || !password || !role) {
    throw new ApiError(400, "Missing required registration fields");
  }

  const run = async (transaction) => {
    const existingUser = await User.findOne({
      where: { email },
      transaction,
    });

    if (existingUser) {
      throw new ApiError(400, "Email already exists");
    }

    if (phone) {
      const existingPhone = await User.findOne({
        where: { phone },
        transaction,
      });

      if (existingPhone) {
        throw new ApiError(400, "Phone already exists");
      }
    }

    const roleRecord = await getRoleByName(role, transaction);
    const passwordHash = await hashPassword(password);

    const user = await User.create(
      {
        role_id: roleRecord.id,
        full_name,
        email,
        phone,
        password_hash: passwordHash,
      },
      { transaction }
    );

    await UserPrivacy.create(
      {
        user_id: user.id,
        share_data_with_dentists: true,
        share_data_for_research: false,
        updated_at: new Date(),
      },
      { transaction }
    );

    if (acceptedTerms) {
      await sequelize.query(
        `
        INSERT INTO tos_acceptance (user_id, accepted, accepted_at)
        VALUES (:userId, TRUE, NOW())
        `,
        {
          replacements: { userId: user.id },
          transaction,
        }
      );
    }

    const hydratedUser = await User.findByPk(user.id, {
      include: [{ model: Role, as: "role" }],
      transaction,
    });

    const token = generateToken({
      id: hydratedUser.id,
      email: hydratedUser.email,
      role: hydratedUser.role.name,
    });

    return {
      user: buildAuthPayload(hydratedUser),
      token,
    };
  };

  if (existingTransaction) {
    return run(existingTransaction);
  }

  return sequelize.transaction(run);
};

const registerUser = async ({
  first_name,
  last_name,
  email,
  phone,
  password,
  agree_to_terms,
}) => {
  const full_name = `${first_name} ${last_name}`.trim();

  return createUser({
    full_name,
    email,
    phone: phone || null,
    password,
    role: "patient",
    acceptedTerms: agree_to_terms,
  });
};

const registerDoctor = async ({
  full_name,
  email,
  phone,
  password,
  license_number,
  specialization = null,
  bio = null,
  clinic_id = null,
}) => {
  return sequelize.transaction(async (transaction) => {
    const result = await createUser({
      full_name,
      email,
      phone: phone || null,
      password,
      role: "dentist",
      transaction,
    });

    await Dentist.create(
      {
        user_id: result.user.id,
        clinic_id,
        license_number,
        specialization,
        bio,
      },
      { transaction }
    );

    return result;
  });
};

const loginUser = async ({ email, password }, { expectedRole } = {}) => {
  if (!email || !password) {
    throw new ApiError(400, "Email and password are required");
  }

  const user = await User.findOne({
    where: { email },
    include: [{ model: Role, as: "role" }],
  });

  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (!user.password_hash) {
    throw new ApiError(401, "This account uses social login");
  }

  const isMatch = await comparePassword(password, user.password_hash);
  if (!isMatch) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (expectedRole && normalizeRole(user.role?.name) !== normalizeRole(expectedRole)) {
    throw new ApiError(403, `This login is only for ${expectedRole} accounts`);
  }

  const token = generateToken({
    id: user.id,
    email: user.email,
    role: user.role?.name,
  });

  return {
    user: buildAuthPayload(user),
    token,
  };
};

const getMe = async (userId) => {
  const user = await User.findByPk(userId, {
    include: [{ model: Role, as: "role" }],
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return {
    ...buildAuthPayload(user),
    created_at: user.created_at,
  };
};

module.exports = {
  registerUser,
  registerDoctor,
  loginUser,
  getMe,
};
