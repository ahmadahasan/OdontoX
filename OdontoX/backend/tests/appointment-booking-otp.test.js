"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const ACCESS_CONTROL_PATH = path.join(ROOT, "src/services/access-control.service.js");
const EMAIL_PATH = path.join(ROOT, "src/services/email.service.js");
const SMS_PATH = path.join(ROOT, "src/services/sms.service.js");
const OTP_SERVICE_PATH = path.join(ROOT, "src/services/appointment-booking-otp.service.js");

const otps = [];
const sentEmails = [];
const sentSms = [];
const actors = new Map();
const slots = new Map();
let deliveryFailure = null;

function newestActiveOtp({ userId, slotId }) {
  return [...otps]
    .filter(
      (otp) =>
        Number(otp.user_id) === Number(userId) &&
        Number(otp.slot_id) === Number(slotId) &&
        otp.purpose === "appointment_booking" &&
        !otp.consumed_at,
    )
    .sort((left, right) => Number(right.id) - Number(left.id))[0] || null;
}

function makeOtp(payload) {
  return {
    id: otps.length + 1,
    ...payload,
    async save() {
      return this;
    },
  };
}

function installMocks() {
  otps.length = 0;
  sentEmails.length = 0;
  sentSms.length = 0;
  deliveryFailure = null;
  actors.clear();
  slots.clear();

  process.env.JWT_SECRET = "test-secret-with-enough-length-for-booking-otp";
  process.env.BOOKING_OTP_TTL_SECONDS = "300";
  process.env.BOOKING_OTP_RESEND_COOLDOWN_SECONDS = "60";
  process.env.BOOKING_OTP_MAX_ATTEMPTS = "3";
  process.env.BOOKING_OTP_DELIVERY_CHANNEL = "email";

  actors.set(1, { id: 1, role: "patient", phone: "+962791234567", email: "patient@example.test" });
  actors.set(2, { id: 2, role: "dentist", phone: "+962791234568", email: "dentist@example.test" });
  slots.set(10, { id: 10, status: "available" });

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      AppointmentBookingOtp: {
        findOne: async ({ where }) => newestActiveOtp({ userId: where.user_id, slotId: where.slot_id }),
        update: async (values, { where }) => {
          let count = 0;
          otps.forEach((otp) => {
            if (
              Number(otp.user_id) === Number(where.user_id) &&
              Number(otp.slot_id) === Number(where.slot_id) &&
              otp.purpose === where.purpose &&
              !otp.consumed_at
            ) {
              Object.assign(otp, values);
              count += 1;
            }
          });
          return [count];
        },
        create: async (payload) => {
          const otp = makeOtp(payload);
          otps.push(otp);
          return otp;
        },
      },
      TimeSlot: {
        findByPk: async (id) => slots.get(Number(id)) || null,
      },
    },
  };

  require.cache[ACCESS_CONTROL_PATH] = {
    id: ACCESS_CONTROL_PATH,
    filename: ACCESS_CONTROL_PATH,
    loaded: true,
    exports: {
      assertPhoneCompleted: async (actorId) => actors.get(Number(actorId)),
    },
  };

  require.cache[EMAIL_PATH] = {
    id: EMAIL_PATH,
    filename: EMAIL_PATH,
    loaded: true,
    exports: {
      sendBookingOtpEmail: async (message) => {
        if (deliveryFailure) {
          throw deliveryFailure;
        }
        sentEmails.push(message);
      },
    },
  };

  require.cache[SMS_PATH] = {
    id: SMS_PATH,
    filename: SMS_PATH,
    loaded: true,
    exports: {
      sendSms: async (message) => {
        sentSms.push(message);
      },
    },
  };

  delete require.cache[OTP_SERVICE_PATH];
}

function extractCode() {
  const match = sentEmails[0]?.code.match(/\b(\d{6})\b/);
  assert.ok(match, "email payload should include a 6-digit code");
  return match[1];
}

beforeEach(installMocks);

describe("appointment booking OTP", () => {
  it("requests a patient email OTP and stores only a hash", async () => {
    const { requestBookingOtp } = require("../src/services/appointment-booking-otp.service");

    const response = await requestBookingOtp({ actorId: 1, slotId: 10 });
    const code = extractCode();

    assert.equal(response.delivery_channel, "email");
    assert.equal(response.masked_email, "pa***@example.test");
    assert.equal(response.expires_in_seconds, 300);
    assert.equal(sentEmails[0].to, "patient@example.test");
    assert.equal(sentSms.length, 0);
    assert.equal(otps.length, 1);
    assert.equal(otps[0].code_hash.includes(code), false);
    assert.equal(otps[0].attempts, 0);
  });

  it("rejects OTP requests for non-patient accounts", async () => {
    const { requestBookingOtp } = require("../src/services/appointment-booking-otp.service");

    await assert.rejects(
      () => requestBookingOtp({ actorId: 2, slotId: 10 }),
      /only available for patient accounts/,
    );
    assert.equal(sentEmails.length, 0);
  });

  it("enforces resend cooldown", async () => {
    const { requestBookingOtp } = require("../src/services/appointment-booking-otp.service");

    await requestBookingOtp({ actorId: 1, slotId: 10 });
    await assert.rejects(
      () => requestBookingOtp({ actorId: 1, slotId: 10 }),
      /Please wait .* seconds/,
    );
  });

  it("invalidates OTP records when email delivery fails", async () => {
    const { requestBookingOtp } = require("../src/services/appointment-booking-otp.service");
    deliveryFailure = new Error("Email failed");

    await assert.rejects(
      () => requestBookingOtp({ actorId: 1, slotId: 10 }),
      /Email failed/,
    );

    assert.equal(otps.length, 1);
    assert.ok(otps[0].consumed_at);
  });

  it("tracks incorrect attempts and consumes a valid OTP once", async () => {
    const { requestBookingOtp, verifyBookingOtp } = require("../src/services/appointment-booking-otp.service");

    await requestBookingOtp({ actorId: 1, slotId: 10 });
    const code = extractCode();

    await assert.rejects(
      () => verifyBookingOtp({ userId: 1, slotId: 10, code: "000000" }),
      /incorrect/,
    );
    assert.equal(otps[0].attempts, 1);

    await verifyBookingOtp({ userId: 1, slotId: 10, code });
    assert.ok(otps[0].consumed_at);

    await assert.rejects(
      () => verifyBookingOtp({ userId: 1, slotId: 10, code }),
      /invalid or expired/,
    );
  });

  it("expires OTPs and prevents later use", async () => {
    const { requestBookingOtp, verifyBookingOtp } = require("../src/services/appointment-booking-otp.service");

    await requestBookingOtp({ actorId: 1, slotId: 10 });
    const code = extractCode();
    otps[0].expires_at = new Date(Date.now() - 1000);

    await assert.rejects(
      () => verifyBookingOtp({ userId: 1, slotId: 10, code }),
      /expired/,
    );
    assert.ok(otps[0].consumed_at);
  });
});
