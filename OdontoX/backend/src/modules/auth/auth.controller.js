const asyncHandler = require("../../utils/asyncHandler");
const {
  registerSchema,
  registerDoctorSchema,
  loginSchema,
} = require("./auth.validation");
const {
  registerUser,
  registerDoctor,
  loginUser,
  getMe,
} = require("./auth.service");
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

const login = asyncHandler(async (req, res) => {
  const { error, value } = loginSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await loginUser(value);

  res.status(200).json({
    success: true,
    message: "Login successful",
    data,
  });
});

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
  login,
  me,
};
