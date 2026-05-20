"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");
const Module = require("node:module");

const express = require("express");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const HASH_PATH = path.join(ROOT, "src/utils/hash.js");

const users = new Map();
let originalLoad;

function makeUser({ id, email, password = "Password123!", role, oauthSubject = null }) {
  return {
    id,
    full_name: `${role} User`,
    email,
    phone: "+15550000000",
    password_hash: password,
    oauth_provider: oauthSubject ? "google" : null,
    oauth_subject: oauthSubject,
    role: { name: role },
    async update(values) {
      Object.assign(this, values);
    },
    async reload() {
      return this;
    },
  };
}

function resetUsers() {
  users.clear();
  [
    makeUser({ id: 1, email: "patient@example.test", role: "patient" }),
    makeUser({ id: 2, email: "dentist@example.test", role: "dentist" }),
    makeUser({ id: 3, email: "admin@example.test", role: "admin" }),
  ].forEach((user) => users.set(user.email, user));
}

function installMocks() {
  resetUsers();
  process.env.JWT_SECRET = "test-secret-with-enough-length-for-scoped-auth";
  process.env.JWT_EXPIRES_IN = "1h";
  process.env.GOOGLE_CLIENT_ID = "google-client-id.test";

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
          if (where.oauth_subject) {
            return [...users.values()].find((user) => user.oauth_subject === where.oauth_subject) || null;
          }
          if (where.email) {
            return users.get(where.email) || null;
          }
          return null;
        },
        create: async (payload) => {
          const user = makeUser({
            id: users.size + 1,
            email: payload.email,
            password: payload.password_hash,
            role: payload.role_id === 1 ? "patient" : "unknown",
            oauthSubject: payload.oauth_subject,
          });
          user.full_name = payload.full_name;
          user.phone = payload.phone;
          users.set(user.email, user);
          return user;
        },
        findByPk: async (id) => [...users.values()].find((user) => Number(user.id) === Number(id)) || null,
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

  originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === "google-auth-library") {
      return {
        OAuth2Client: class {
          async verifyIdToken({ idToken }) {
            const [email, sub = `sub-${email}`, name = "Google User"] = idToken.split("|");
            return {
              getPayload: () => ({ email, sub, name }),
            };
          }
        },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  [
    "src/modules/auth/auth.service.js",
    "src/modules/auth/auth.controller.js",
    "src/modules/auth/auth.routes.js",
    "src/services/google-auth.service.js",
    "src/controllers/auth-google.controller.js",
    "src/routes/oauth.routes.js",
  ].forEach((relativePath) => {
    delete require.cache[path.join(ROOT, relativePath)];
  });
}

function createServer() {
  const authRoutes = require("../src/modules/auth/auth.routes");
  const oauthRoutes = require("../src/routes/oauth.routes");
  const errorMiddleware = require("../src/middlewares/error.middleware");
  const app = express();

  app.use(express.json());
  app.use("/", oauthRoutes);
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

function credentials(email, password = "Password123!") {
  return { email, password };
}

beforeEach(installMocks);

afterEach(() => {
  if (originalLoad) {
    Module._load = originalLoad;
    originalLoad = null;
  }
});

describe("role-scoped auth endpoints", () => {
  it("allows patient login only through the patient endpoint", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/auth/patient/login", credentials("patient@example.test"));

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.user.role, "patient");
      assert.equal(typeof res.body.data.token, "string");
    });
  });

  it("rejects invalid patient credentials", async () => {
    await withServer(async (server) => {
      const res = await request(
        server,
        "POST",
        "/auth/patient/login",
        credentials("patient@example.test", "wrong-password"),
      );

      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });
  });

  it("allows dentist login only through the dentist endpoint", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/auth/dentist/login", credentials("dentist@example.test"));

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.user.role, "dentist");
      assert.equal(typeof res.body.data.token, "string");
    });
  });

  it("rejects invalid dentist credentials", async () => {
    await withServer(async (server) => {
      const res = await request(
        server,
        "POST",
        "/auth/dentist/login",
        credentials("dentist@example.test", "wrong-password"),
      );

      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });
  });

  it("allows admin login only through the admin endpoint", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/auth/admin/login", credentials("admin@example.test"));

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.user.role, "admin");
      assert.equal(typeof res.body.data.token, "string");
    });
  });

  it("rejects invalid admin credentials", async () => {
    await withServer(async (server) => {
      const res = await request(
        server,
        "POST",
        "/auth/admin/login",
        credentials("admin@example.test", "wrong-password"),
      );

      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });
  });

  it("rejects wrong-role portal login before issuing a token", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/auth/patient/login", credentials("dentist@example.test"));

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.equal(res.body.data, undefined);
    });
  });

  it("rejects the deprecated shared login endpoint", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/auth/login", credentials("patient@example.test"));

      assert.equal(res.status, 410);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /no longer available/i);
    });
  });

  it("allows Google auth only for patient accounts", async () => {
    await withServer(async (server) => {
      users.get("patient@example.test").oauth_subject = "google-patient";

      const res = await request(server, "POST", "/auth/google", {
        id_token: "patient@example.test|google-patient|Patient User",
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.user.role, "patient");
      assert.equal(typeof res.body.token, "string");
    });
  });

  it("rejects Google auth for existing non-patient accounts", async () => {
    await withServer(async (server) => {
      const res = await request(server, "POST", "/auth/google", {
        id_token: "dentist@example.test|google-dentist|Dentist User",
      });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /patient accounts/i);
    });
  });
});
