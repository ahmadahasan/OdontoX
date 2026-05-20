"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const ACCESS_CONTROL_PATH = path.join(ROOT, "src/services/access-control.service.js");
const NOTIFICATION_PATH = path.join(ROOT, "src/services/notification.service.js");
const OTP_PATH = path.join(ROOT, "src/services/appointment-booking-otp.service.js");
const BOOKING_PATH = path.join(ROOT, "src/services/appointment-booking.service.js");

let otpVerifications = 0;

function installMocks() {
  otpVerifications = 0;
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const slot = {
    id: 10,
    dentist_id: 20,
    slot_date: tomorrow,
    status: "available",
    type: "appointment",
  };

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      TimeSlot: {
        findByPk: async () => slot,
      },
      Appointment: {
        create: async (payload) => ({ id: 99, ...payload }),
      },
      sequelize: {
        transaction: async (fn) => fn({}),
        query: async () => [{ affectedRows: 1 }],
      },
    },
  };

  require.cache[ACCESS_CONTROL_PATH] = {
    id: ACCESS_CONTROL_PATH,
    filename: ACCESS_CONTROL_PATH,
    loaded: true,
    exports: {
      assertPhoneCompleted: async () => ({ id: 1, role: "patient", phone: "+962791234567" }),
      assertCanAccessPatient: async () => true,
      getUserContext: async () => ({ id: 1, role: "patient" }),
    },
  };

  require.cache[NOTIFICATION_PATH] = {
    id: NOTIFICATION_PATH,
    filename: NOTIFICATION_PATH,
    loaded: true,
    exports: {
      createNotification: async () => {},
    },
  };

  require.cache[OTP_PATH] = {
    id: OTP_PATH,
    filename: OTP_PATH,
    loaded: true,
    exports: {
      verifyBookingOtp: async ({ code }) => {
        otpVerifications += 1;
        if (code !== "123456") {
          const ApiError = require("../src/utils/ApiError");
          throw new ApiError(400, "Verification code is incorrect");
        }
      },
    },
  };

  delete require.cache[BOOKING_PATH];
}

beforeEach(installMocks);

describe("appointment booking OTP precondition", () => {
  it("requires a valid OTP when public patient booking asks for OTP enforcement", async () => {
    const { bookAppointment } = require("../src/services/appointment-booking.service");

    await assert.rejects(
      () => bookAppointment({ actorId: 1, payload: { slot_id: 10 }, requireOtp: true }),
      /Verification code is incorrect/,
    );

    const appointment = await bookAppointment({
      actorId: 1,
      payload: { slot_id: 10, otp_code: "123456" },
      requireOtp: true,
    });

    assert.equal(appointment.id, 99);
    assert.equal(otpVerifications, 2);
  });

  it("keeps shared booking callers compatible when OTP enforcement is not requested", async () => {
    const { bookAppointment } = require("../src/services/appointment-booking.service");

    const appointment = await bookAppointment({ actorId: 1, payload: { slot_id: 10 } });

    assert.equal(appointment.id, 99);
    assert.equal(otpVerifications, 0);
  });
});
