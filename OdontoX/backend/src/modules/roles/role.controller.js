const asyncHandler = require("../../utils/asyncHandler");
const { listRoles, getRoleById } = require("./role.service");

const getRoles = asyncHandler(async (req, res) => {
  const data = await listRoles();
  res.status(200).json({
    success: true,
    message: "Roles fetched successfully",
    data,
  });
});

const getRole = asyncHandler(async (req, res) => {
  const data = await getRoleById(req.params.id);
  res.status(200).json({
    success: true,
    message: "Role fetched successfully",
    data,
  });
});

module.exports = {
  getRoles,
  getRole,
};
