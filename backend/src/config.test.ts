import assert from "node:assert/strict";
import test from "node:test";
import { getConfig } from "./config.js";

const validEnvironment = {
  DATABASE_URL: "postgres://localhost/test",
  REDIS_URL: "redis://localhost:6379",
  INBOUND_WEBHOOK_SECRET: "i".repeat(32),
  ADMIN_API_TOKEN: "a".repeat(32),
};

test("uses Railway PORT when API_PORT is not explicitly configured", () => {
  assert.equal(getConfig({ ...validEnvironment, PORT: "8080" }).API_PORT, 8080);
});

test("explicit API_PORT takes precedence over Railway PORT", () => {
  assert.equal(
    getConfig({ ...validEnvironment, API_PORT: "3002", PORT: "8080" }).API_PORT,
    3002,
  );
});
