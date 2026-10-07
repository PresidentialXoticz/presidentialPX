import assert from "node:assert/strict";
import test from "node:test";
import { createMicrosoftGraphTokenProvider, toMicrosoft365InboundEmail } from "./microsoft-graph.js";

test("normalizes Microsoft Graph messages and makes stable internal message identifiers", () => {
  const message = {
    id: "graph-id",
    internetMessageId: "<message-1@example.com>",
    from: { emailAddress: { address: "customer@example.com" } },
    toRecipients: [{ emailAddress: { address: "orders@example.com" } }],
    subject: "Order question",
    body: { contentType: "html", content: "<p>Hello&nbsp;there</p><script>ignored()</script>" },
    receivedDateTime: "2026-10-06T12:00:00Z",
  };
  const first = toMicrosoft365InboundEmail(message, "orders@example.com");
  const second = toMicrosoft365InboundEmail(message, "orders@example.com");
  assert.deepEqual(first, second);
  assert.equal(first?.from, "customer@example.com");
  assert.equal(first?.to, "orders@example.com");
  assert.equal(first?.text, "Hello there");
  assert.match(first?.id ?? "", /^ms365:[a-f0-9]{64}$/);
});

test("ignores self-sent, removed, and empty Microsoft Graph messages", () => {
  assert.equal(
    toMicrosoft365InboundEmail({
      id: "self",
      from: { emailAddress: { address: "orders@example.com" } },
      body: { content: "Sent by mailbox" },
    }, "orders@example.com"),
    null,
  );
  assert.equal(
    toMicrosoft365InboundEmail({
      id: "deleted",
      "@removed": { reason: "deleted" },
    }, "orders@example.com"),
    null,
  );
  assert.equal(
    toMicrosoft365InboundEmail({
      id: "empty",
      from: { emailAddress: { address: "customer@example.com" } },
      body: { content: "" },
    }, "orders@example.com"),
    null,
  );
});

test("requests a Microsoft Graph application token and caches it until near expiry", async () => {
  let tokenRequests = 0;
  const getToken = createMicrosoftGraphTokenProvider({
    MS365_TENANT_ID: "tenant-id",
    MS365_CLIENT_ID: "client-id",
    MS365_CLIENT_SECRET: "client-secret",
  }, async (input, init) => {
    tokenRequests += 1;
    assert.equal(String(input), "https://login.microsoftonline.com/tenant-id/oauth2/v2.0/token");
    assert.equal(init?.method, "POST");
    return new Response(JSON.stringify({ access_token: "test-token", expires_in: 3600 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  assert.equal(await getToken(), "test-token");
  assert.equal(await getToken(), "test-token");
  assert.equal(tokenRequests, 1);
});
