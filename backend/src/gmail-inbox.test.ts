import assert from "node:assert/strict";
import test from "node:test";
import {
  createGmailInboxTokenProvider,
  startGmailInboxPolling,
  toGmailInboundEmail,
} from "./gmail-inbox.js";

test("normalizes Gmail text messages and creates stable mailbox-scoped identifiers", () => {
  const message = {
    id: "gmail-message-id",
    internalDate: "1791297600000",
    labelIds: ["INBOX"],
    payload: {
      mimeType: "multipart/alternative",
      headers: [
        { name: "From", value: "Customer Name <CUSTOMER@example.com>" },
        { name: "To", value: "orders@example.com" },
        { name: "Subject", value: "Custom shirt" },
      ],
      parts: [{
        mimeType: "text/plain",
        body: { data: Buffer.from("Hello about my order").toString("base64url") },
      }],
    },
  };
  const first = toGmailInboundEmail(message, "orders@example.com");
  const second = toGmailInboundEmail(message, "orders@example.com");
  assert.deepEqual(first, second);
  assert.equal(first?.from, "customer@example.com");
  assert.equal(first?.to, "orders@example.com");
  assert.equal(first?.text, "Hello about my order");
  assert.match(first?.id ?? "", /^gmail:[a-f0-9]{64}$/);
});

test("converts HTML-only Gmail bodies and ignores self-sent or empty messages", () => {
  const base = {
    id: "gmail-message-id",
    payload: {
      headers: [
        { name: "From", value: "customer@example.com" },
        { name: "To", value: "orders@example.com" },
      ],
      mimeType: "text/html",
      body: { data: Buffer.from("<p>Hello&nbsp;there</p><script>ignored()</script>").toString("base64url") },
    },
  };
  assert.equal(toGmailInboundEmail(base, "orders@example.com")?.text, "Hello there");
  assert.equal(
    toGmailInboundEmail({
      ...base,
      payload: { ...base.payload, headers: [{ name: "From", value: "orders@example.com" }] },
    }, "orders@example.com"),
    null,
  );
  assert.equal(
    toGmailInboundEmail({
      ...base,
      payload: { ...base.payload, body: { data: "" } },
    }, "orders@example.com"),
    null,
  );
});

test("refreshes Gmail inbox OAuth tokens and caches them until near expiry", async () => {
  let tokenRequests = 0;
  const getToken = createGmailInboxTokenProvider({
    GMAIL_CLIENT_ID: "client-id",
    GMAIL_CLIENT_SECRET: "client-secret",
    GMAIL_INBOX_REFRESH_TOKEN: "inbox-refresh-token",
  }, async (input, init) => {
    tokenRequests += 1;
    assert.equal(String(input), "https://oauth2.googleapis.com/token");
    assert.equal(init?.method, "POST");
    const body = new URLSearchParams(String(init?.body));
    assert.equal(body.get("refresh_token"), "inbox-refresh-token");
    return new Response(JSON.stringify({ access_token: "test-token", expires_in: 3600 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  assert.equal(await getToken(), "test-token");
  assert.equal(await getToken(), "test-token");
  assert.equal(tokenRequests, 1);
});

test("polls Gmail inbox messages into the existing inbound queue", async () => {
  const queued: unknown[] = [];
  const sql: string[] = [];
  const lastReceivedAt = new Date(Date.now() - 10 * 60_000);
  const lockClient = {
    query: async (statement: string) => {
      sql.push(statement);
      if (statement.includes("pg_try_advisory_lock")) return { rows: [{ locked: true }] };
      if (statement.includes("SELECT last_received_at")) return { rows: [{ last_received_at: lastReceivedAt }] };
      return { rows: [], rowCount: 1 };
    },
    release: () => {},
  };
  const pool = { connect: async () => lockClient };
  const queue = {
    add: async (_name: string, email: unknown, options: unknown) => {
      queued.push({ email, options });
      return {};
    },
  };
  const fetcher: typeof fetch = async (input) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return new Response(JSON.stringify({ access_token: "test-token", expires_in: 3600 }), { status: 200 });
    }
    if (url.startsWith("https://gmail.googleapis.com/gmail/v1/users/me/messages?")) {
      assert.match(new URL(url).searchParams.get("q") ?? "", /^in:inbox after:/);
      return new Response(JSON.stringify({ messages: [{ id: "gmail-message-id" }] }), { status: 200 });
    }
    return new Response(JSON.stringify({
      id: "gmail-message-id",
      internalDate: String(Date.now()),
      labelIds: ["INBOX"],
      payload: {
        headers: [
          { name: "From", value: "customer@example.com" },
          { name: "To", value: "orders@example.com" },
          { name: "Subject", value: "Question" },
        ],
        mimeType: "text/plain",
        body: { data: Buffer.from("Can you help?").toString("base64url") },
      },
    }), { status: 200 });
  };

  const stop = startGmailInboxPolling({
    config: {
      GMAIL_CLIENT_ID: "client-id",
      GMAIL_CLIENT_SECRET: "client-secret",
      GMAIL_INBOX_REFRESH_TOKEN: "refresh-token",
      GMAIL_INBOX_ADDRESS: "orders@example.com",
    },
    pool: pool as never,
    queue: queue as never,
    intervalMs: 60_000,
    fetcher,
  });
  await stop();
  assert.equal(queued.length, 1);
  assert.match(sql.join("\n"), /UPDATE gmail_mail_sync/);
});
