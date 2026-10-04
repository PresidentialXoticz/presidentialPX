import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  createSquarePaymentLink,
  parseSquarePaymentEvent,
  verifySquareWebhookSignature,
} from "./square.js";

test("creates a hosted Square checkout link with an idempotency key and exact cents", async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    requestedUrl = String(input);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({
      payment_link: {
        id: "link-1",
        url: "https://square.link/u/test",
        order_id: "order-1",
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const result = await createSquarePaymentLink({
      accessToken: "test-token",
      environment: "sandbox",
      apiVersion: "2025-10-16",
      locationId: "location-1",
      idempotencyKey: "payment-request-1",
      description: "Approved quote",
      amountCents: 3250,
      currency: "USD",
      redirectUrl: "https://example.com/payment-return",
    });
    assert.equal(requestedUrl, "https://connect.squareupsandbox.com/v2/online-checkout/payment-links");
    assert.equal(requestBody?.idempotency_key, "payment-request-1");
    assert.equal(result.paymentUrl, "https://square.link/u/test");
    assert.equal(result.orderId, "order-1");
    const quickPay = requestBody?.quick_pay as { price_money: { amount: number } };
    assert.equal(quickPay.price_money.amount, 3250);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("verifies Square webhook signature against configured URL and raw bytes", () => {
  const rawBody = Buffer.from('{"event_id":"event-1"}');
  const notificationUrl = "https://api.example.com/webhooks/square";
  const signatureKey = "square-test-signature-key";
  const signature = createHmac("sha256", signatureKey)
    .update(notificationUrl)
    .update(rawBody)
    .digest("base64");

  assert.equal(
    verifySquareWebhookSignature({ rawBody, signature, signatureKey, notificationUrl }),
    true,
  );
  assert.equal(
    verifySquareWebhookSignature({
      rawBody: Buffer.from(`${rawBody.toString("utf8")} `),
      signature,
      signatureKey,
      notificationUrl,
    }),
    false,
  );
  assert.equal(
    verifySquareWebhookSignature({
      rawBody,
      signature,
      signatureKey,
      notificationUrl: "http://api.example.com/webhooks/square",
    }),
    false,
  );
});

test("parses completed payment events and ignores malformed objects", () => {
  const event = parseSquarePaymentEvent({
    event_id: "event-1",
    type: "payment.updated",
    merchant_id: "merchant-1",
    data: {
      type: "payment",
      id: "payment-1",
      object: {
        payment: {
          id: "payment-1",
          order_id: "square-order-1",
          status: "COMPLETED",
          amount_money: { amount: 2500, currency: "USD" },
        },
      },
    },
  });
  assert.equal(event?.payment?.status, "COMPLETED");
  assert.equal(event?.payment?.amount_money?.amount, 2500);
  assert.equal(parseSquarePaymentEvent({ type: "payment.updated" }), undefined);
});
