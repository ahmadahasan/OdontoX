#!/usr/bin/env node
/**
 * Wait for the backend /api/health endpoint to respond 200 before running smoke
 * tests. Eliminates the cold-start ECONNREFUSED failure documented in
 * docs/bugs/known_issues.md.
 *
 * Usage:
 *   node tests/wait-for-health.js
 *
 * Environment variables:
 *   SMOKE_BASE_URL   - backend URL (default: http://127.0.0.1:5000)
 *   WAIT_TIMEOUT_MS  - total wait time before giving up (default: 30000)
 *   WAIT_INTERVAL_MS - poll interval (default: 500)
 */

"use strict";

const http = require("http");
const { URL } = require("url");

const BASE_URL = (process.env.SMOKE_BASE_URL || "http://127.0.0.1:5000").replace(/\/$/, "");
const TIMEOUT_MS = Number(process.env.WAIT_TIMEOUT_MS || 30000);
const INTERVAL_MS = Number(process.env.WAIT_INTERVAL_MS || 500);

function ping() {
  return new Promise((resolve) => {
    const url = new URL("/api/health", BASE_URL);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: "GET",
        timeout: 2000,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

async function main() {
  const start = Date.now();
  process.stdout.write(`Waiting for ${BASE_URL}/api/health `);
  while (Date.now() - start < TIMEOUT_MS) {
    if (await ping()) {
      process.stdout.write(` OK (${Date.now() - start}ms)\n`);
      process.exit(0);
    }
    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, INTERVAL_MS));
  }
  process.stdout.write(` TIMEOUT after ${TIMEOUT_MS}ms\n`);
  console.error(`Backend at ${BASE_URL} did not become healthy. Is it running?`);
  process.exit(1);
}

main();
