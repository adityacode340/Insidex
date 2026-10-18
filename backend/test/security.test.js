const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const { app, isAllowedOrigin } = require("../server");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("CORS permits local app origins and rejects arbitrary websites", () => {
  assert.equal(isAllowedOrigin(undefined), true);
  assert.equal(isAllowedOrigin("null"), true);
  assert.equal(isAllowedOrigin("http://localhost:5173"), true);
  assert.equal(isAllowedOrigin("https://attacker.example"), false);
});

test("health endpoint reports unavailable database as not ready", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, "database_unavailable");
});

test("protected activity API rejects requests without a bearer token", async () => {
  const response = await fetch(`${baseUrl}/api/activities`);
  assert.equal(response.status, 401);
});

test("login validates malformed input before accessing the database", async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "not-an-email", password: "x" }),
  });
  assert.equal(response.status, 400);
});

test("disallowed CORS origins receive a JSON 403", async () => {
  const response = await fetch(`${baseUrl}/api/health`, { headers: { Origin: "https://attacker.example" } });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).message, "This application origin is not allowed");
});

test("oversized JSON bodies are rejected before route processing", async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: "x".repeat(70 * 1024) }),
  });
  assert.equal(response.status, 413);
});

test("unknown routes return a JSON 404", async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).message, "Route not found");
});

test("API responses include security headers and are not cached", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("login attempts are rate limited per source", async () => {
  let lastResponse;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    lastResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", password: "incorrect-password" }),
    });
    if (lastResponse.status === 429) break;
  }
  assert.equal(lastResponse.status, 429);
  assert.ok(Number(lastResponse.headers.get("retry-after")) > 0);
});
