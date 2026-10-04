import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { inboundEmailSchema, type InboundEmail } from "./inbound-email.js";

const senderEmail = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const match = /<\s*([^<>]+@[^<>\s]+)\s*>/.exec(value);
  const candidate = (match?.[1] ?? value).trim();
  return z.string().email().max(254).safeParse(candidate).success
    ? candidate
    : undefined;
};

const recipientEmail = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  for (const part of value.split(",")) {
    const candidate = senderEmail(part);
    if (candidate) return candidate;
  }
  return undefined;
};

const normalizedEmail = (value: unknown): InboundEmail | undefined => {
  const parsed = inboundEmailSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

const parseEmailDate = (value: unknown): string | undefined => {
  if (typeof value !== "string" || value.length > 200) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const postmarkSchema = z.object({
  MessageID: z.string().min(1).max(200),
  From: z.string().optional(),
  FromFull: z.object({ Email: z.string().optional() }).optional(),
  To: z.string().optional(),
  ToFull: z.array(z.object({ Email: z.string().optional() })).optional(),
  Subject: z.string().max(500).optional(),
  TextBody: z.string().optional(),
  StrippedTextReply: z.string().optional(),
  Date: z.string().optional(),
  Attachments: z.array(z.unknown()).optional(),
}).passthrough();

export type ProviderAdapterResult =
  | { status: "ok"; email: InboundEmail }
  | { status: "unsupported_attachments" }
  | { status: "invalid" };

export const adaptPostmarkInbound = (payload: unknown): ProviderAdapterResult => {
  const parsed = postmarkSchema.safeParse(payload);
  if (!parsed.success) return { status: "invalid" };
  if (parsed.data.Attachments?.length) return { status: "unsupported_attachments" };

  const email = normalizedEmail({
    id: parsed.data.MessageID,
    from: senderEmail(parsed.data.FromFull?.Email) ?? senderEmail(parsed.data.From),
    to: recipientEmail(parsed.data.ToFull?.[0]?.Email) ?? recipientEmail(parsed.data.To),
    subject: parsed.data.Subject ?? "(no subject)",
    text: parsed.data.StrippedTextReply?.trim() || parsed.data.TextBody?.trim(),
    receivedAt: parseEmailDate(parsed.data.Date),
  });
  return email ? { status: "ok", email } : { status: "invalid" };
};

const mailgunHeadersSchema = z.union([
  z.array(z.tuple([z.string(), z.string()])),
  z.array(z.object({ name: z.string(), value: z.string() })),
]);

const mailgunSchema = z.object({
  from: z.string(),
  recipient: z.string(),
  subject: z.string().optional(),
  "body-plain": z.string(),
  "message-headers": z.unknown().optional(),
  attachments: z.array(z.unknown()).optional(),
}).passthrough();

const findMailgunHeader = (value: unknown, names: string[]): string | undefined => {
  const parsed = mailgunHeadersSchema.safeParse(value);
  if (!parsed.success) return undefined;
  for (const entry of parsed.data) {
    const name = Array.isArray(entry) ? entry[0] : entry.name;
    const content = Array.isArray(entry) ? entry[1] : entry.value;
    if (names.some((candidate) => candidate.toLowerCase() === name.toLowerCase())) {
      return content;
    }
  }
  return undefined;
};

export const verifyMailgunJsonSignature = ({
  rawBody,
  timestamp,
  signature,
  signingKey,
  now = Date.now(),
}: {
  rawBody: Buffer;
  timestamp: string | undefined;
  signature: string | undefined;
  signingKey: string;
  now?: number;
}): boolean => {
  if (!timestamp || !/^\d{10}$/.test(timestamp) || !signature || !signingKey) return false;
  if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > 24 * 60 * 60) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const received = Buffer.from(signature, "hex");
  const expected = createHmac("sha256", signingKey)
    .update(timestamp)
    .update(rawBody)
    .digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
};

export const adaptMailgunInboundJson = ({
  payload,
  rawBody,
}: {
  payload: unknown;
  rawBody: Buffer;
}): ProviderAdapterResult => {
  const parsed = mailgunSchema.safeParse(payload);
  if (!parsed.success) return { status: "invalid" };
  if (parsed.data.attachments?.length) return { status: "unsupported_attachments" };

  const messageId = findMailgunHeader(parsed.data["message-headers"], ["message-id", "messageid"]);
  const date = findMailgunHeader(parsed.data["message-headers"], ["date"]);
  const id = messageId?.trim().replace(/^<|>$/g, "") ||
    `mailgun-${createHash("sha256").update(rawBody).digest("hex")}`;
  const email = normalizedEmail({
    id,
    from: senderEmail(parsed.data.from),
    to: recipientEmail(parsed.data.recipient),
    subject: parsed.data.subject ?? "(no subject)",
    text: parsed.data["body-plain"].trim(),
    receivedAt: parseEmailDate(date),
  });
  return email ? { status: "ok", email } : { status: "invalid" };
};

const sendgridHeadersSchema = z.string().max(100_000);

export const adaptSendGridInbound = (payload: unknown): ProviderAdapterResult => {
  const parsedPayload = z.record(z.string(), z.unknown()).safeParse(payload);
  if (!parsedPayload.success) return { status: "invalid" };
  const fields = parsedPayload.data;
  if (typeof fields.attachments === "string" && Number(fields.attachments) > 0) {
    return { status: "unsupported_attachments" };
  }
  const headers = sendgridHeadersSchema.safeParse(fields.headers);
  if (!headers.success) return { status: "invalid" };
  const messageId = /^message-id:\s*<?([^>\r\n]+)>?/im.exec(headers.data)?.[1]?.trim();
  const date = /^date:\s*(.+)$/im.exec(headers.data)?.[1]?.trim();
  const envelope = z.object({
    from: z.string().optional(),
    to: z.array(z.string()).optional(),
  }).passthrough().safeParse(
    typeof fields.envelope === "string"
      ? (() => {
          try {
            return JSON.parse(fields.envelope);
          } catch {
            return null;
          }
        })()
      : fields.envelope,
  );
  if (!messageId || !envelope.success) return { status: "invalid" };

  const email = normalizedEmail({
    id: messageId,
    from: senderEmail(fields.from) ?? senderEmail(envelope.data.from),
    to: recipientEmail(envelope.data.to?.[0]) ?? recipientEmail(fields.to),
    subject: typeof fields.subject === "string" ? fields.subject : "(no subject)",
    text: typeof fields.text === "string" ? fields.text.trim() : undefined,
    receivedAt: parseEmailDate(date),
  });
  return email ? { status: "ok", email } : { status: "invalid" };
};

export const verifyBasicAuthorization = ({
  authorization,
  username,
  password,
}: {
  authorization: string | undefined;
  username: string;
  password: string;
}): boolean => {
  if (!username || !password || !authorization?.startsWith("Basic ")) return false;
  const encoded = authorization.slice(6);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const decoded = Buffer.from(encoded, "base64");
  if (decoded.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "")) return false;
  const separator = decoded.indexOf(":");
  if (separator < 1) return false;
  const expectedUser = Buffer.from(username);
  const receivedUser = decoded.subarray(0, separator);
  const expectedPassword = Buffer.from(password);
  const receivedPassword = decoded.subarray(separator + 1);
  return receivedUser.length === expectedUser.length &&
    receivedPassword.length === expectedPassword.length &&
    timingSafeEqual(receivedUser, expectedUser) &&
    timingSafeEqual(receivedPassword, expectedPassword);
};
