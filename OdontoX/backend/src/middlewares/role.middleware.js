const ApiError = require("../utils/ApiError");
const { Role, User } = require("../models");

const normalizeRole = (role) => {
  const value = String(role || "").trim().toLowerCase();
  if (value === "user") {
    return "patient";
  }
  return value;
};

const resolveRoleFromDb = async (userId) => {
  if (!userId) {
    return "";
  }

  const user = await User.findByPk(userId, {
    include: [{ model: Role, as: "role", attributes: ["name"] }],
    attributes: ["id"],
  });

  return normalizeRole(user?.role?.name || "");
};

const roleMiddleware = (...allowedRoles) => {
  const normalizedAllowed = allowedRoles.map(normalizeRole).filter(Boolean);

  return async (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(403, "Access denied"));
    }

    let role = normalizeRole(req.user.role);

    if (!role && req.user.id) {
      role = await resolveRoleFromDb(req.user.id);
      req.user.role = role;
    }

    if (!normalizedAllowed.includes(role)) {
      const dbRole = await resolveRoleFromDb(req.user.id);
      if (dbRole) {
        req.user.role = dbRole;
        role = dbRole;
      }
    }

    if (!normalizedAllowed.includes(role)) {
      return next(new ApiError(403, "Forbidden: insufficient role"));
    }

    next();
  };
};

module.exports = roleMiddleware;
