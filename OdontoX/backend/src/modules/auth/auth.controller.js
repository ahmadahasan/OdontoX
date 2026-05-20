const asyncHandler = require("../../utils/asyncHandler");
const {
  registerSchema,
  registerDoctorSchema,
  loginSchema,
  passwordResetRequestSchema,
  passwordResetVerifySchema,
  passwordResetCompleteSchema,
} = require("./auth.validation");
const {
  registerUser,
  registerDoctor,
  loginUser,
  getMe,
} = require("./auth.service");
const {
  requestPasswordReset,
  verifyPasswordResetOtp,
  completePasswordReset,
} = require("./password-reset.service");
const ApiError = require("../../utils/ApiError");

const register = asyncHandler(async (req, res) => {
  const { error, value } = registerSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await registerUser(value);

  res.status(201).json({
    success: true,
    message: "Patient registered successfully",
    data,
  });
});

const registerDoctorByAdmin = asyncHandler(async (req, res) => {
  const { error, value } = registerDoctorSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await registerDoctor(value);

  res.status(201).json({
    success: true,
    message: "Doctor account created successfully",
    data,
  });
});

const legacyLogin = asyncHandler(async () => {
  throw new ApiError(
    410,
    "This login endpoint is no longer available. Use the patient, dentist, or admin login endpoint."
  );
});

const loginForRole = (role) => asyncHandler(async (req, res) => {
  const { error, value } = loginSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await loginUser(value, { expectedRole: role });

  res.status(200).json({
    success: true,
    message: "Login successful",
    data,
  });
});

const loginPatient = loginForRole("patient");
const loginDentist = loginForRole("dentist");
const loginAdmin = loginForRole("admin");

const requestPasswordResetForRole = (role) => asyncHandler(async (req, res) => {
  const { error, value } = passwordResetRequestSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await requestPasswordReset({ ...value, role });

  res.status(200).json({
    success: true,
    message: data.message,
    data,
  });
});

const verifyPasswordResetForRole = (role) => asyncHandler(async (req, res) => {
  const { error, value } = passwordResetVerifySchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await verifyPasswordResetOtp({ ...value, role });

  res.status(200).json({
    success: true,
    message: "Verification code accepted",
    data,
  });
});

const completePasswordResetForRole = (role) => asyncHandler(async (req, res) => {
  const { error, value } = passwordResetCompleteSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await completePasswordReset({ ...value, role });

  res.status(200).json({
    success: true,
    message: "Password reset successfully",
    data,
  });
});

const requestPatientPasswordReset = requestPasswordResetForRole("patient");
const verifyPatientPasswordReset = verifyPasswordResetForRole("patient");
const completePatientPasswordReset = completePasswordResetForRole("patient");
const requestDentistPasswordReset = requestPasswordResetForRole("dentist");
const verifyDentistPasswordReset = verifyPasswordResetForRole("dentist");
const completeDentistPasswordReset = completePasswordResetForRole("dentist");
const requestAdminPasswordReset = requestPasswordResetForRole("admin");
const verifyAdminPasswordReset = verifyPasswordResetForRole("admin");
const completeAdminPasswordReset = completePasswordResetForRole("admin");

const me = asyncHandler(async (req, res) => {
  const data = await getMe(req.user.id);

  res.status(200).json({
    success: true,
    message: "Current user fetched successfully",
    data,
  });
});

module.exports = {
  register,
  registerDoctorByAdmin,
  legacyLogin,
  loginPatient,
  loginDentist,
  loginAdmin,
  requestPatientPasswordReset,
  verifyPatientPasswordReset,
  completePatientPasswordReset,
  requestDentistPasswordReset,
  verifyDentistPasswordReset,
  completeDentistPasswordReset,
  requestAdminPasswordReset,
  verifyAdminPasswordReset,
  completeAdminPasswordReset,
  me,
};
