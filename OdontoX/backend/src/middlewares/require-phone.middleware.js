const jwt = require("jsonwebtoken");
const sequelize = require("../config/db");
const ApiError = require("../utils/ApiError");

const requirePhoneMiddleware = async (req, res, next) => {
  try {
    if (!req.user?.id) {
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith("Bearer ")) {
        const decoded = jwt.verify(authHeader.split(" ")[1], process.env.JWT_SECRET);
        req.user = {
          ...decoded,
          id: decoded.id || decoded.user_id,
          user_id: decoded.user_id || decoded.id,
        };
      }
    }

    if (!req.user?.id) {
      return next(new ApiError(401, "Missing authenticated user before phone check"));
    }

    const [rows] = await sequelize.query(
      `
      SELECT phone
      FROM users
      WHERE id = :userId
      LIMIT 1
      `,
      {
        replacements: { userId: req.user.id },
      }
    );

    if (rows.length === 0) {
      return next(new ApiError(404, "User not found"));
    }

    const phone = rows[0].phone;
    if (!phone || !String(phone).trim()) {
      return next(
        new ApiError(
          403,
          "Phone number is required before using the system. Please complete your profile."
        )
      );
    }

    next();
  } catch (error) {
    next(new ApiError(401, "Invalid or expired token"));
  }
};

module.exports = requirePhoneMiddleware;
