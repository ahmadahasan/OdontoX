const express = require("express");
const { aiBookingHandler } = require("./internal.controller");

const router = express.Router();

router.post("/ai-bookings", aiBookingHandler);

module.exports = router;
