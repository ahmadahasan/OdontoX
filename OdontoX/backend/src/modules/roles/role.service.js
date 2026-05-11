const ApiError = require("../../utils/ApiError");
const { Role } = require("../../models");

const mapRole = (role) => ({
  id: Number(role.id),
  name: role.name,
});

const listRoles = async () => {
  const roles = await Role.findAll({
    order: [["id", "ASC"]],
  });

  return roles.map(mapRole);
};

const getRoleById = async (roleId) => {
  const role = await Role.findByPk(roleId);
  if (!role) {
    throw new ApiError(404, "Role not found");
  }
  return mapRole(role);
};

module.exports = {
  listRoles,
  getRoleById,
};
