import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const inboundEmailSchema = z.object({
  id: z.string().min(1).max(200),
  from: z.string().email().max(254),
  to: z.string().email().max(254),
  subject: z.string().max(500).default("(no subject)"),
  text: z.string().min(1).max(30_000),
  receivedAt: z.string().datetime({ offset: true }).optional(),
}).strict();

export type InboundEmail = z.infer<typeof inboundEmailSchema>;

export const verifyWebhookSignature = ({
  rawBody,
  timestamp,
  signature,
  secret,
  now = Date.now(),
}: {
  rawBody: Buffer;
  timestamp: string | undefined;
  signature: string | undefined;
  secret: string;
  now?: number;
}): boolean => {
  if (!timestamp || !signature || !/^\d{10}$/.test(timestamp)) return false;
  const requestSeconds = Number(timestamp);
  const currentSeconds = Math.floor(now / 1000);
  if (Math.abs(currentSeconds - requestSeconds) > 300) return false;

  const match = /^sha256=([a-f0-9]{64})$/i.exec(signature);
  if (!match) return false;
  const received = Buffer.from(match[1], "hex");
  const expected = createHmac("sha256", secret)
    .update(timestamp)
    .update(".")
    .update(rawBody)
    .digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
};

export const createWebhookSignature = (
  rawBody: Buffer,
  timestamp: string,
  secret: string,
): string =>
  `sha256=${createHmac("sha256", secret)
    .update(timestamp)
    .update(".")
    .update(rawBody)
    .digest("hex")}`;
