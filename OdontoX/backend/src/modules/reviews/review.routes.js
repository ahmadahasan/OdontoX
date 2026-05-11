const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getReviews,
  getReview,
  createReviewHandler,
  updateReviewHandler,
} = require("./review.controller");

const router = express.Router();

router.get("/", authMiddleware, getReviews);
router.get("/:id", authMiddleware, getReview);
router.post("/", authMiddleware, roleMiddleware("dentist", "admin"), createReviewHandler);
router.patch("/:id", authMiddleware, roleMiddleware("dentist", "admin"), updateReviewHandler);

module.exports = router;
