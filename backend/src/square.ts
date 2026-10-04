import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const createPaymentLinkResponseSchema = z.object({
  payment_link: z.object({
    id: z.string().min(1),
    url: z.string().url(),
    order_id: z.string().min(1),
  }),
});

export type SquareEnvironment = "sandbox" | "production";

export const createSquarePaymentLink = async ({
  accessToken,
  environment,
  apiVersion,
  locationId,
  idempotencyKey,
  description,
  amountCents,
  currency,
  redirectUrl,
}: {
  accessToken: string;
  environment: SquareEnvironment;
  apiVersion: string;
  locationId: string;
  idempotencyKey: string;
  description: string;
  amountCents: number;
  currency: string;
  redirectUrl: string;
}): Promise<{ paymentLinkId: string; paymentUrl: string; orderId: string }> => {
  if (!accessToken || !locationId) throw new Error("Square checkout is not configured");
  const apiBase = environment === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(`${apiBase}/v2/online-checkout/payment-links`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "Square-Version": apiVersion,
      },
      body: JSON.stringify({
        idempotency_key: idempotencyKey,
        quick_pay: {
          name: description.slice(0, 100),
          price_money: { amount: amountCents, currency },
          location_id: locationId,
        },
        checkout_options: redirectUrl ? { redirect_url: redirectUrl } : undefined,
        payment_note: `Quote ${idempotencyKey}`,
      }),
      signal: controller.signal,
    });

    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const errors = z.object({
        errors: z.array(z.object({
          code: z.string().optional(),
          detail: z.string().optional(),
        }).passthrough()).optional(),
      }).safeParse(result);
      const details = errors.success
        ? errors.data.errors?.map((error) => error.code ?? error.detail ?? "Square API error").join(", ")
        : undefined;
      throw new Error(`Square payment link request failed (${response.status})${details ? `: ${details}` : ""}`);
    }

    const parsed = createPaymentLinkResponseSchema.safeParse(result);
    if (!parsed.success) {
      throw new Error("Square returned a malformed payment link response");
    }
    return {
      paymentLinkId: parsed.data.payment_link.id,
      paymentUrl: parsed.data.payment_link.url,
      orderId: parsed.data.payment_link.order_id,
    };
  } finally {
    clearTimeout(timeout);
  }
};

export const verifySquareWebhookSignature = ({
  rawBody,
  signature,
  signatureKey,
  notificationUrl,
}: {
  rawBody: Buffer;
  signature: string | undefined;
  signatureKey: string;
  notificationUrl: string;
}): boolean => {
  if (!signature || !signatureKey || !notificationUrl.startsWith("https://")) return false;
  const received = Buffer.from(signature, "base64");
  if (!received.length || received.toString("base64") !== signature) return false;
  const expected = createHmac("sha256", signatureKey)
    .update(notificationUrl)
    .update(rawBody)
    .digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
};

export const parseSquarePaymentEvent = (value: unknown) => {
  const eventSchema = z.object({
    event_id: z.string().min(1).max(200),
    type: z.string().min(1).max(100),
    merchant_id: z.string().optional(),
    data: z.object({
      object: z.object({
        payment: z.object({
          id: z.string().min(1).max(200),
          order_id: z.string().min(1).max(200).optional(),
          status: z.string().min(1).max(40),
          amount_money: z.object({
            amount: z.number().int().nonnegative(),
            currency: z.string().length(3),
          }).optional(),
        }).optional(),
      }).passthrough(),
    }).passthrough(),
  }).passthrough();

  const parsed = eventSchema.safeParse(value);
  if (!parsed.success) return undefined;
  return {
    eventId: parsed.data.event_id,
    eventType: parsed.data.type,
    merchantId: parsed.data.merchant_id,
    payment: parsed.data.data.object.payment,
  };
};
