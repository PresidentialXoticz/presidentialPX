import assert from "node:assert/strict";
import test from "node:test";
import { assertApiSecrets, getConfig, isGmailInboxConfigured, isMicrosoft365Configured } from "./config.js";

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

test("allows the worker to load config without API-only secrets", () => {
  const workerConfig = getConfig({
    DATABASE_URL: validEnvironment.DATABASE_URL,
    REDIS_URL: validEnvironment.REDIS_URL,
  });
  assert.equal(workerConfig.INBOUND_WEBHOOK_SECRET, "");
  assert.equal(workerConfig.ADMIN_API_TOKEN, "");
});

test("requires sufficiently long API-only secrets before the API starts", () => {
  assert.throws(
    () => assertApiSecrets({ INBOUND_WEBHOOK_SECRET: "", ADMIN_API_TOKEN: "" }),
    /INBOUND_WEBHOOK_SECRET must contain at least 32 characters/,
  );
  assert.throws(
    () => assertApiSecrets({
      INBOUND_WEBHOOK_SECRET: "i".repeat(32),
      ADMIN_API_TOKEN: "",
    }),
    /ADMIN_API_TOKEN must contain at least 32 characters/,
  );
  assert.doesNotThrow(() => assertApiSecrets({
    INBOUND_WEBHOOK_SECRET: "i".repeat(32),
    ADMIN_API_TOKEN: "a".repeat(32),
  }));
});

test("enables Microsoft 365 polling only when the full mailbox configuration is present", () => {
  const base = getConfig(validEnvironment);
  assert.equal(isMicrosoft365Configured(base), false);
  assert.equal(isMicrosoft365Configured({
    ...base,
    MS365_TENANT_ID: "tenant-id",
    MS365_CLIENT_ID: "client-id",
    MS365_CLIENT_SECRET: "client-secret",
    MS365_INBOX_ADDRESS: "orders@example.com",
  }), true);
  assert.throws(
    () => getConfig({
      ...validEnvironment,
      MS365_TENANT_ID: "tenant-id",
    }),
    /must be configured together/,
  );
});

test("enables Gmail inbox polling only with mailbox and read-only token settings", () => {
  const base = getConfig(validEnvironment);
  assert.equal(isGmailInboxConfigured(base), false);
  const configured = {
    ...base,
    GMAIL_CLIENT_ID: "client-id",
    GMAIL_CLIENT_SECRET: "client-secret",
    GMAIL_INBOX_REFRESH_TOKEN: "read-only-refresh-token",
    GMAIL_INBOX_ADDRESS: "orders@example.com",
  };
  assert.equal(isGmailInboxConfigured(configured), true);
  assert.throws(
    () => getConfig({
      ...validEnvironment,
      GMAIL_INBOX_ADDRESS: "orders@example.com",
    }),
    /must be configured together for Gmail inbox polling/,
  );
});
