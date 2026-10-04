import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  adaptMailgunInboundJson,
  adaptPostmarkInbound,
  adaptSendGridInbound,
  verifyBasicAuthorization,
  verifyMailgunJsonSignature,
} from "./providers.js";

const mailgunSigningKey = "mailgun-test-signing-key";
const now = 1_800_000_000_000;
const timestamp = String(Math.floor(now / 1000));

test("adapts a Postmark inbound message and reports its attachments", () => {
  const result = adaptPostmarkInbound({
    MessageID: "postmark-message-1",
    From: "Customer Name <customer@example.com>",
    FromFull: { Email: "customer@example.com" },
    To: "orders@example.com",
    ToFull: [{ Email: "orders@example.com" }],
    Subject: "Custom shirt",
    TextBody: "Please send details.",
    Date: "Sat, 03 Oct 2026 12:00:00 +0000",
    Attachments: [],
  });
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.equal(result.email.id, "postmark-message-1");
    assert.equal(result.email.from, "customer@example.com");
    assert.equal(result.email.text, "Please send details.");
  }
  assert.deepEqual(
    adaptPostmarkInbound({
      MessageID: "postmark-message-2",
      From: "customer@example.com",
      To: "orders@example.com",
      TextBody: "Here is my design",
      Attachments: [{ Name: "design.png" }],
    }),
    { status: "unsupported_attachments" },
  );
});

test("validates Mailgun signature against timestamp and the exact raw JSON body", () => {
  const rawBody = Buffer.from(JSON.stringify({
    from: "Customer Name <customer@example.com>",
    recipient: "orders@example.com",
    subject: "Bulk order",
    "body-plain": "Can you quote 20 shirts?",
    "message-headers": [
      ["Message-Id", "<mailgun-message-1>"],
      ["Date", "Sat, 03 Oct 2026 12:00:00 +0000"],
    ],
    attachments: [],
  }));
  const signature = createHmac("sha256", mailgunSigningKey)
    .update(timestamp)
    .update(rawBody)
    .digest("hex");
  assert.equal(
    verifyMailgunJsonSignature({
      rawBody,
      timestamp,
      signature,
      signingKey: mailgunSigningKey,
      now,
    }),
    true,
  );
  assert.equal(
    verifyMailgunJsonSignature({
      rawBody: Buffer.from(`${rawBody.toString("utf8")} `),
      timestamp,
      signature,
      signingKey: mailgunSigningKey,
      now,
    }),
    false,
  );
  const result = adaptMailgunInboundJson({
    payload: JSON.parse(rawBody.toString("utf8")),
    rawBody,
  });
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.equal(result.email.id, "mailgun-message-1");
    assert.equal(result.email.from, "customer@example.com");
  }
});

test("adapts SendGrid Inbound Parse fields and flags attachment submissions", () => {
  const result = adaptSendGridInbound({
    headers: "Message-ID: <sendgrid-message-1>\r\nDate: Sat, 03 Oct 2026 12:00:00 +0000",
    from: "Customer Name <customer@example.com>",
    to: "orders@example.com",
    envelope: JSON.stringify({ from: "customer@example.com", to: ["orders@example.com"] }),
    subject: "Order question",
    text: "Can you help with sizing?",
    attachments: "0",
  });
  assert.equal(result.status, "ok");
  if (result.status === "ok") assert.equal(result.email.id, "sendgrid-message-1");
  assert.deepEqual(
    adaptSendGridInbound({
      headers: "Message-ID: <sendgrid-message-2>",
      from: "customer@example.com",
      to: "orders@example.com",
      envelope: '{"from":"customer@example.com","to":["orders@example.com"]}',
      text: "See attached.",
      attachments: "1",
    }),
    { status: "unsupported_attachments" },
  );
});

test("checks webhook Basic Auth without accepting invalid encodings", () => {
  const authorization = `Basic ${Buffer.from("provider-user:provider-password").toString("base64")}`;
  assert.equal(
    verifyBasicAuthorization({
      authorization,
      username: "provider-user",
      password: "provider-password",
    }),
    true,
  );
  assert.equal(
    verifyBasicAuthorization({
      authorization: "Basic not-base64!",
      username: "provider-user",
      password: "provider-password",
    }),
    false,
  );
});
