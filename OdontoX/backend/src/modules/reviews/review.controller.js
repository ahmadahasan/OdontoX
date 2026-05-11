const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const { listReviews, getReviewById, createReview, updateReview } = require("./review.service");

const getReviews = asyncHandler(async (req, res) => {
  const data = await listReviews(req.user);
  res.status(200).json({ success: true, message: "Reviews fetched successfully", data });
});

const getReview = asyncHandler(async (req, res) => {
  const data = await getReviewById({ reviewId: req.params.id, user: req.user });
  res.status(200).json({ success: true, message: "Review fetched successfully", data });
});

const createReviewHandler = asyncHandler(async (req, res) => {
  const { xray_id, notes, status } = req.body;
  if (!xray_id) {
    throw new ApiError(400, "xray_id is required");
  }
  const data = await createReview({
    xray_id,
    dentist_id: req.user.id,
    notes,
    status,
  });
  res.status(201).json({ success: true, message: "Review created successfully", data });
});

const updateReviewHandler = asyncHandler(async (req, res) => {
  const { notes, status } = req.body;
  if (!status) {
    throw new ApiError(400, "status is required");
  }
  const data = await updateReview({
    reviewId: req.params.id,
    user: req.user,
    notes,
    status,
  });
  res.status(200).json({ success: true, message: "Review updated successfully", data });
});

module.exports = {
  getReviews,
  getReview,
  createReviewHandler,
  updateReviewHandler,
};
