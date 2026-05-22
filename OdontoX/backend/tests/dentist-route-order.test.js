"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");

const ROUTES_INDEX_PATH = path.resolve(__dirname, "../src/routes/index.js");

describe("dentist route ordering", () => {
  it("keeps public dentist aggregate routes before dentist-only workspace routes", () => {
    const source = fs.readFileSync(ROUTES_INDEX_PATH, "utf8");
    const publicDentistMount = 'router.use("/dentists", dentistRoutes)';
    const workspaceDentistMount = 'router.use("/dentists", authMiddleware, requirePhoneMiddleware, dentistWorkspaceRoutes)';

    assert.ok(source.includes(publicDentistMount), "public dentist routes must be mounted");
    assert.ok(source.includes(workspaceDentistMount), "dentist workspace routes must be mounted");
    assert.ok(
      source.indexOf(publicDentistMount) < source.indexOf(workspaceDentistMount),
      "patients must reach /api/dentists before dentist-only workspace role checks"
    );
  });
});
