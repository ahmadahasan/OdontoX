const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");

const listReviews = async (user) => {
  let clause = "";
  let replacements = {};

  if (user.role === "dentist") {
    clause = "WHERE dr.dentist_id = :userId";
    replacements = { userId: user.id };
  } else if (user.role === "patient") {
    clause = "WHERE x.patient_id = :userId";
    replacements = { userId: user.id };
  }

  const [rows] = await sequelize.query(
    `
    SELECT
      dr.id,
      dr.xray_id,
      dr.dentist_id,
      dr.notes,
      dr.status,
      x.patient_id,
      dentist.full_name AS dentist_name
    FROM dentist_reviews dr
    JOIN xrays x ON x.id = dr.xray_id
    LEFT JOIN users dentist ON dentist.id = dr.dentist_id
    ${clause}
    ORDER BY dr.id DESC
    `,
    {
      replacements,
    }
  );

  return rows;
};

const getReviewById = async ({ reviewId, user }) => {
  const rows = await listReviews(user);
  const review = rows.find((item) => Number(item.id) === Number(reviewId));

  if (!review) {
    throw new ApiError(404, "Review not found");
  }

  return review;
};

const createReview = async ({ xray_id, dentist_id, notes, status = "pending" }) => {
  const [existingRows] = await sequelize.query(
    `
    SELECT id
    FROM dentist_reviews
    WHERE xray_id = :xrayId AND dentist_id = :dentistId
    ORDER BY id DESC
    LIMIT 1
    `,
    {
      replacements: {
        xrayId: xray_id,
        dentistId: dentist_id,
      },
    }
  );

  if (existingRows.length > 0) {
    const reviewId = existingRows[0].id;
    await sequelize.query(
      `
      UPDATE dentist_reviews
      SET notes = :notes, status = :status
      WHERE id = :reviewId
      `,
      {
        replacements: {
          reviewId,
          notes: notes || null,
          status,
        },
      }
    );

    return getReviewById({
      reviewId,
      user: { id: dentist_id, role: "dentist" },
    });
  }

  const [result] = await sequelize.query(
    `
    INSERT INTO dentist_reviews (
      xray_id,
      dentist_id,
      notes,
      status
    )
    VALUES (
      :xrayId,
      :dentistId,
      :notes,
      :status
    )
    `,
    {
      replacements: {
        xrayId: xray_id,
        dentistId: dentist_id,
        notes: notes || null,
        status,
      },
    }
  );

  const reviewId = typeof result === "number" ? result : result?.insertId;

  return getReviewById({
    reviewId,
    user: { id: dentist_id, role: "dentist" },
  });
};

const updateReview = async ({ reviewId, user, notes, status }) => {
  await getReviewById({ reviewId, user });

  await sequelize.query(
    `
    UPDATE dentist_reviews
    SET notes = :notes, status = :status
    WHERE id = :reviewId
    `,
    {
      replacements: {
        reviewId,
        notes: notes || null,
        status,
      },
    }
  );

  return getReviewById({ reviewId, user });
};

module.exports = {
  listReviews,
  getReviewById,
  createReview,
  updateReview,
};
