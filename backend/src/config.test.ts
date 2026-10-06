import assert from "node:assert/strict";
import test from "node:test";
import { getConfig } from "./config.js";

const validEnvironment = {
  DATABASE_URL: "postgres://localhost/test",
  REDIS_URL: "redis://localhost:6379",
  INBOUND_WEBHOOK_SECRET: "i".repeat(32),
  ADMIN_API_TOKEN: "a".repeat(32),
};

test("uses Railway PORT when both Railway PORT and API_PORT are configured", () => {
  assert.equal(
    getConfig({ ...validEnvironment, API_PORT: "3002", PORT: "8080" }).API_PORT,
    8080,
  );
});

test("uses API_PORT when Railway PORT is not configured", () => {
  assert.equal(getConfig({ ...validEnvironment, API_PORT: "3002" }).API_PORT, 3002);
});

test("defaults to port 3001 when neither port variable is configured", () => {
  assert.equal(getConfig(validEnvironment).API_PORT, 3001);
});
