const fs = require("fs");
const path = require("path");
const ApiError = require("../../utils/ApiError");
const { comparePassword, hashPassword } = require("../../utils/hash");
const { Role, User, UserPrivacy } = require("../../models");

// URL-prefix root-cause fix: store relative-to-API paths only.
// Frontend `toApiUrl` prepends `VITE_API_BASE_URL` (which already ends with
// `/api`). Embedding `/api/...` here caused `/api/api/...` 404s.
const toProfilePictureUrl = (row) =>
  row.profile_image_url
    ? `/profile/picture/${row.id}?v=${encodeURIComponent(
        row.updated_at || row.created_at || Date.now()
      )}`
    : null;

const mapUserProfile = (row) => {
  const fullName = row.full_name || "";
  const [firstName = "", ...rest] = fullName.split(" ");
  const lastName = rest.join(" ");

  return {
    id: row.id,
    first_name: firstName,
    last_name: lastName,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    date_of_birth: row.date_of_birth,
    medical_conditions: row.medical_conditions || null,
    current_medications: row.current_medications || null,
    profile_picture_url: toProfilePictureUrl(row),
    role: row.role?.name || row.role,
    is_2fa_enabled: Boolean(row.is_2fa_enabled),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

const getHydratedUser = async (userId) => {
  const user = await User.findByPk(userId, {
    include: [{ model: Role, as: "role" }],
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return user;
};

const getUserProfile = async ({ userId }) => mapUserProfile(await getHydratedUser(userId));

const getProfilesDir = () => path.resolve(process.cwd(), "uploads", "profiles");

const resolveSafeProfileUploadPath = (storedPath) => {
  if (!storedPath) return null;

  const profilesDir = getProfilesDir();
  const absolutePath = path.resolve(process.cwd(), storedPath);
  const relative = path.relative(profilesDir, absolutePath);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }

  return absolutePath;
};

const unlinkProfileUploadIfSafe = async (storedPath) => {
  const absolutePath = resolveSafeProfileUploadPath(storedPath);
  if (!absolutePath) return;

  try {
    await fs.promises.unlink(absolutePath);
  } catch (error) {
    if (error && error.code !== "ENOENT") {
      console.warn(
        `[Profile] Failed to delete profile image file: ${error.message}`
      );
    }
  }
};

const updateUserProfile = async ({
  userId,
  first_name,
  last_name,
  email,
  phone,
  date_of_birth,
  medical_conditions,
  current_medications,
  profile_picture = undefined,
}) => {
  const full_name = `${first_name} ${last_name}`.trim();
  const user = await getHydratedUser(userId);
  const previousProfileImageUrl = user.profile_image_url;

  const existingUser = await User.findOne({
    where: { email },
  });
  if (existingUser && Number(existingUser.id) !== Number(userId)) {
    throw new ApiError(400, "Email already exists");
  }

  // Profile-correction policy: phone and date_of_birth are user-editable.
  // The previous hard-reject blocked users from correcting bad initial values.
  // Uniqueness on phone is still enforced below to guard data integrity.
  const nextPhone = typeof phone === "undefined" ? user.phone : phone || null;

  const nextDateOfBirth =
    date_of_birth === "" || date_of_birth === null || typeof date_of_birth === "undefined"
      ? user.date_of_birth
      : date_of_birth;
  const normalizeOptionalText = (value, currentValue) => {
    if (typeof value === "undefined") {
      return currentValue || null;
    }
    const normalized = String(value || "").trim();
    return normalized || null;
  };
  const nextMedicalConditions = normalizeOptionalText(
    medical_conditions,
    user.medical_conditions
  );
  const nextCurrentMedications = normalizeOptionalText(
    current_medications,
    user.current_medications
  );

  if (nextPhone) {
    const existingPhone = await User.findOne({
      where: { phone: nextPhone },
    });
    if (existingPhone && Number(existingPhone.id) !== Number(userId)) {
      throw new ApiError(400, "Phone already exists");
    }
  }

  await user.update({
    full_name,
    email,
    phone: nextPhone,
    date_of_birth: nextDateOfBirth,
    medical_conditions: nextMedicalConditions,
    current_medications: nextCurrentMedications,
    profile_image_url:
      typeof profile_picture === "undefined" ? user.profile_image_url : profile_picture,
    updated_at: new Date(),
  });

  if (
    typeof profile_picture !== "undefined" &&
    previousProfileImageUrl &&
    previousProfileImageUrl !== profile_picture
  ) {
    await unlinkProfileUploadIfSafe(previousProfileImageUrl);
  }

  return getUserProfile({ userId });
};

const deleteUserProfilePicture = async ({ userId }) => {
  const user = await getHydratedUser(userId);
  const previousProfileImageUrl = user.profile_image_url;

  await user.update({
    profile_image_url: null,
    updated_at: new Date(),
  });

  await unlinkProfileUploadIfSafe(previousProfileImageUrl);

  return getUserProfile({ userId });
};

const getUserProfilePicturePath = async ({ userId }) => {
  const user = await getHydratedUser(userId);
  const storedPath = user.profile_image_url;

  if (!storedPath) {
    throw new ApiError(404, "Profile picture not found");
  }

  const absolutePath = path.resolve(process.cwd(), storedPath);
  if (!fs.existsSync(absolutePath)) {
    throw new ApiError(404, "Profile picture file not found");
  }

  return { absolutePath };
};

const updateUserPassword = async ({
  userId,
  current_password,
  new_password,
}) => {
  const user = await User.findByPk(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (!user.password_hash) {
    throw new ApiError(400, "This account uses social login");
  }

  const matches = await comparePassword(current_password, user.password_hash);
  if (!matches) {
    throw new ApiError(400, "Current password is incorrect");
  }

  await user.update({
    password_hash: await hashPassword(new_password),
    updated_at: new Date(),
  });

  return { updated: true };
};

const getUserPrivacy = async ({ userId }) => {
  const privacy = await UserPrivacy.findByPk(userId);

  if (!privacy) {
    throw new ApiError(404, "Privacy settings not found");
  }

  return {
    user_id: privacy.user_id,
    share_data_with_dentists: Boolean(privacy.share_data_with_dentists),
    share_data_for_research: Boolean(privacy.share_data_for_research),
    updated_at: privacy.updated_at,
  };
};

const updateUserPrivacy = async ({
  userId,
  share_data_with_dentists,
  share_data_for_research,
}) => {
  const privacy = await UserPrivacy.findByPk(userId);

  if (!privacy) {
    throw new ApiError(404, "Privacy settings not found");
  }

  await privacy.update({
    share_data_with_dentists,
    share_data_for_research,
    updated_at: new Date(),
  });

  return getUserPrivacy({ userId });
};

module.exports = {
  getUserProfile,
  updateUserProfile,
  deleteUserProfilePicture,
  getUserProfilePicturePath,
  updateUserPassword,
  getUserPrivacy,
  updateUserPrivacy,
};
