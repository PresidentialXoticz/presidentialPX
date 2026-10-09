import assert from "node:assert/strict";
import test from "node:test";
import { createGmailSender } from "./gmail.js";

test("sends owner-alert attachments through the Gmail API", async () => {
  let rawMessage = "";
  const sender = createGmailSender({
    clientId: "client-id",
    clientSecret: "client-secret",
    refreshToken: "refresh-token",
  }, async (input, init) => {
    if (String(input) === "https://oauth2.googleapis.com/token") {
      return new Response(JSON.stringify({ access_token: "access-token" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    const request = JSON.parse(String(init?.body)) as { raw: string };
    rawMessage = Buffer.from(request.raw, "base64url").toString("utf8");
    return new Response(JSON.stringify({ id: "gmail-message-id" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });

  const messageId = await sender.send({
    from: "business@example.com",
    to: "owner@example.com",
    subject: "New order inquiry",
    text: "The design file is attached.",
    attachments: [{
      filename: "customer-design.pdf",
      content: Buffer.from("sample design"),
      contentType: "application/octet-stream",
    }],
  });

  assert.equal(messageId, "gmail-message-id");
  assert.match(rawMessage, /multipart\/mixed/);
  assert.match(rawMessage, /customer-design\.pdf/);
  assert.match(rawMessage, /c2FtcGxlIGRlc2lnbg==/);
});
