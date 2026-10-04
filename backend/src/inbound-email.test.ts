import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createWebhookSignature,
  inboundEmailSchema,
  verifyWebhookSignature,
} from "./inbound-email.js";

const secret = "test-secret-long-enough-for-local-unit-tests-123";
const now = 1_800_000_000_000;
const timestamp = String(Math.floor(now / 1000));
const rawBody = Buffer.from(JSON.stringify({
  id: "message-1",
  from: "customer@example.com",
  to: "orders@example.com",
  subject: "Custom shirt",
  text: "Please send details.",
}));

test("accepts a valid signed webhook within the replay window", () => {
  const signature = createWebhookSignature(rawBody, timestamp, secret);
  assert.equal(
    verifyWebhookSignature({ rawBody, timestamp, signature, secret, now }),
    true,
  );
});

test("rejects an invalid signature and stale timestamps", () => {
  const signature = createWebhookSignature(rawBody, timestamp, secret);
  assert.equal(
    verifyWebhookSignature({ rawBody, timestamp, signature: "sha256=bad", secret, now }),
    false,
  );
  assert.equal(
    verifyWebhookSignature({
      rawBody,
      timestamp,
      signature,
      secret,
      now: now + 301_000,
    }),
    false,
  );
  assert.equal(
    verifyWebhookSignature({
      rawBody: Buffer.from(`${rawBody.toString("utf8")} `),
      timestamp,
      signature,
      secret,
      now,
    }),
    false,
  );
});

test("normalizes optional fields but rejects unexpected provider fields", () => {
  const parsed = inboundEmailSchema.parse({
    id: "message-2",
    from: "customer@example.com",
    to: "orders@example.com",
    text: "Question",
  });
  assert.equal(parsed.subject, "(no subject)");
  assert.throws(() => inboundEmailSchema.parse({
    id: "message-3",
    from: "customer@example.com",
    to: "orders@example.com",
    text: "Question",
    html: "<p>Question</p>",
  }));
});
