"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { beforeEach, describe, it } = require("node:test");

const express = require("express");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const HASH_PATH = path.join(ROOT, "src/utils/hash.js");
const EMAIL_PATH = path.join(ROOT, "src/services/email.service.js");
const PASSWORD_RESET_SERVICE_PATH = path.join(ROOT, "src/modules/auth/password-reset.service.js");

const users = new Map();
const otps = [];
const sentEmails = [];

function makeUser({ id, email, password = "Password123!", role, oauthSubject = null }) {
  return {
    id,
    full_name: `${role} User`,
    email,
    phone: "+15550000000",
    password_hash: password,
    oauth_provider: oauthSubject ? "google" : null,
    oauth_subject: oauthSubject,
    is_active: true,
    role: { name: role },
    async update(values) {
      Object.assign(this, values);
      return this;
    },
    async save() {
      return this;
    },
  };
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

function newestActiveOtp({ userId, role }) {
  return [...otps]
    .filter(
      (otp) =>
        Number(otp.user_id) === Number(userId) &&
        otp.role === role &&
        !otp.consumed_at,
    )
    .sort((left, right) => Number(right.id) - Number(left.id))[0] || null;
}

function resetFixtures() {
  users.clear();
  otps.length = 0;
  sentEmails.length = 0;

  [
    makeUser({ id: 1, email: "patient@example.test", role: "patient" }),
    makeUser({ id: 2, email: "dentist@example.test", role: "dentist" }),
    makeUser({ id: 3, email: "admin@example.test", role: "admin" }),
    makeUser({
      id: 4,
      email: "google-patient@example.test",
      password: null,
      role: "patient",
      oauthSubject: "google-patient",
    }),
  ].forEach((user) => users.set(user.email, user));
}

function installMocks() {
  resetFixtures();
  process.env.JWT_SECRET = "test-secret-with-enough-length-for-password-reset";
  process.env.PASSWORD_RESET_OTP_TTL_SECONDS = "300";
  process.env.PASSWORD_RESET_OTP_RESEND_COOLDOWN_SECONDS = "60";
  process.env.PASSWORD_RESET_OTP_MAX_ATTEMPTS = "3";

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      Dentist: {},
      Role: {
        findOne: async ({ where }) => ({ id: where.name === "patient" ? 1 : 99, name: where.name }),
      },
      User: {
        findOne: async ({ where }) => {
          if (where.email) {
            const user = users.get(String(where.email).toLowerCase()) || null;
            if (user && where.is_active === true && !user.is_active) return null;
            return user;
          }
          return null;
        },
        findByPk: async (id) => [...users.values()].find((user) => Number(user.id) === Number(id)) || null,
      },
      PasswordResetOtp: {
        findOne: async ({ where }) => newestActiveOtp({ userId: where.user_id, role: where.role }),
        update: async (values, { where }) => {
          let count = 0;
          otps.forEach((otp) => {
            if (
              Number(otp.user_id) === Number(where.user_id) &&
              otp.role === where.role &&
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
      UserPrivacy: {},
      sequelize: {
        transaction: async (fn) => fn({}),
        query: async () => {},
      },
    },
  };

  require.cache[HASH_PATH] = {
    id: HASH_PATH,
    filename: HASH_PATH,
    loaded: true,
    exports: {
      hashPassword: async (password) => password,
      comparePassword: async (password, passwordHash) => password === passwordHash,
    },
  };

  require.cache[EMAIL_PATH] = {
    id: EMAIL_PATH,
    filename: EMAIL_PATH,
    loaded: true,
    exports: {
      sendPasswordResetOtpEmail: async (message) => {
        sentEmails.push(message);
      },
    },
  };

  [
    PASSWORD_RESET_SERVICE_PATH,
    path.join(ROOT, "src/modules/auth/auth.service.js"),
    path.join(ROOT, "src/modules/auth/auth.controller.js"),
    path.join(ROOT, "src/modules/auth/auth.routes.js"),
  ].forEach((modulePath) => {
    delete require.cache[modulePath];
  });
}

function createServer() {
  const authRoutes = require("../src/modules/auth/auth.routes");
  const errorMiddleware = require("../src/middlewares/error.middleware");
  const app = express();

  app.use(express.json());
  app.use("/auth", authRoutes);
  app.use(errorMiddleware);

  return http.createServer(app);
}

async function request(server, method, urlPath, body) {
  return new Promise((resolve, reject) => {
    const address = server.address();
    const payload = body ? JSON.stringify(body) : "";
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: address.port,
        path: urlPath,
        method,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null });
        });
      },
    );

    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function withServer(fn) {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await fn(server);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function latestCode() {
  const code = sentEmails.at(-1)?.code;
  assert.match(code, /^\d{6}$/);
  return code;
}

beforeEach(installMocks);

describe("password reset", () => {
  it("does not enumerate accounts in the request step", async () => {
    await withServer(async (server) => {
      const valid = await request(server, "POST", "/auth/patient/password-reset/request", {
        email: "patient@example.test",
      });
      const invalid = await request(server, "POST", "/auth/patient/password-reset/request", {
        email: "missing@example.test",
      });

      assert.equal(valid.status, 200);
      assert.equal(invalid.status, 200);
      assert.deepEqual(valid.body, invalid.body);
      assert.equal(sentEmails.length, 1);
    });
  });

  it("does not let the wrong role reset through another portal", async () => {
    await withServer(async (server) => {
      const requestRes = await request(server, "POST", "/auth/patient/password-reset/request", {
        email: "dentist@example.test",
      });
      const verifyRes = await request(server, "POST", "/auth/patient/password-reset/verify", {
        email: "dentist@example.test",
        code: "123456",
      });

      assert.equal(requestRes.status, 200);
      assert.equal(sentEmails.length, 0);
      assert.equal(verifyRes.status, 400);
    });
  });

  it("expires OTPs safely", async () => {
    await withServer(async (server) => {
      await request(server, "POST", "/auth/patient/password-reset/request", {
        email: "patient@example.test",
      });
      const code = latestCode();
      otps[0].expires_at = new Date(Date.now() - 1000);

      const res = await request(server, "POST", "/auth/patient/password-reset/verify", {
        email: "patient@example.test",
        code,
      });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /expired/i);
      assert.ok(otps[0].consumed_at);
    });
  });

  it("enforces max OTP attempts", async () => {
    await withServer(async (server) => {
      await request(server, "POST", "/auth/patient/password-reset/request", {
        email: "patient@example.test",
      });

      for (let i = 0; i < 2; i += 1) {
        const res = await request(server, "POST", "/auth/patient/password-reset/verify", {
          email: "patient@example.test",
          code: "000000",
        });
        assert.equal(res.status, 400);
      }

      const finalRes = await request(server, "POST", "/auth/patient/password-reset/verify", {
        email: "patient@example.test",
        code: "000000",
      });

      assert.equal(finalRes.status, 429);
      assert.ok(otps[0].consumed_at);
    });
  });

  it("uses reset tokens once and updates the password without auto-login", async () => {
    await withServer(async (server) => {
      await request(server, "POST", "/auth/patient/password-reset/request", {
        email: "patient@example.test",
      });
      const verifyRes = await request(server, "POST", "/auth/patient/password-reset/verify", {
        email: "patient@example.test",
        code: latestCode(),
      });

      assert.equal(verifyRes.status, 200);
      assert.equal(typeof verifyRes.body.data.reset_token, "string");

      const completeRes = await request(server, "POST", "/auth/patient/password-reset/complete", {
        email: "patient@example.test",
        reset_token: verifyRes.body.data.reset_token,
        new_password: "NewPassword123!",
        confirm_password: "NewPassword123!",
      });

      assert.equal(completeRes.status, 200);
      assert.equal(completeRes.body.data.updated, true);
      assert.equal(completeRes.body.data.token, undefined);

      const oldLogin = await request(server, "POST", "/auth/patient/login", {
        email: "patient@example.test",
        password: "Password123!",
      });
      const newLogin = await request(server, "POST", "/auth/patient/login", {
        email: "patient@example.test",
        password: "NewPassword123!",
      });
      const secondComplete = await request(server, "POST", "/auth/patient/password-reset/complete", {
        email: "patient@example.test",
        reset_token: verifyRes.body.data.reset_token,
        new_password: "AnotherPassword123!",
        confirm_password: "AnotherPassword123!",
      });

      assert.equal(oldLogin.status, 401);
      assert.equal(newLogin.status, 200);
      assert.equal(secondComplete.status, 400);
    });
  });

  it("creates a password for a Google-created patient after email verification", async () => {
    await withServer(async (server) => {
      await request(server, "POST", "/auth/patient/password-reset/request", {
        email: "google-patient@example.test",
      });
      const verifyRes = await request(server, "POST", "/auth/patient/password-reset/verify", {
        email: "google-patient@example.test",
        code: latestCode(),
      });
      const completeRes = await request(server, "POST", "/auth/patient/password-reset/complete", {
        email: "google-patient@example.test",
        reset_token: verifyRes.body.data.reset_token,
        new_password: "GooglePassword123!",
        confirm_password: "GooglePassword123!",
      });
      const loginRes = await request(server, "POST", "/auth/patient/login", {
        email: "google-patient@example.test",
        password: "GooglePassword123!",
      });

      assert.equal(completeRes.status, 200);
      assert.equal(loginRes.status, 200);
    });
  });
});
