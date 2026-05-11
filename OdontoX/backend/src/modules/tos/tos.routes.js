const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const {
  getMyTosAcceptances,
  getUserTosAcceptances,
  acceptTosHandler,
} = require("./tos.controller");

const router = express.Router();

router.get("/", authMiddleware, getMyTosAcceptances);
router.get("/:userId", authMiddleware, getUserTosAcceptances);
router.post("/accept", authMiddleware, acceptTosHandler);

module.exports = router;
