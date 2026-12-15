import { createHash } from "node:crypto";
import type { Queue } from "bullmq";
import type { Pool } from "pg";
import { z } from "zod";
import type { AppConfig } from "./config.js";
import type { InboundEmail } from "./inbound-email.js";
import { inboundEmailSchema } from "./inbound-email.js";
import { logger } from "./logger.js";
import { isBulkMail } from "./email-attention.js";

const gmailOrigin = "https://gmail.googleapis.com";
const gmailApi = `${gmailOrigin}/gmail/v1`;

type GmailPart = {
  mimeType?: string;
  filename?: string;
  body?: { data?: string };
  parts?: GmailPart[];
};

type GmailMessage = {
  id: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: GmailPart & { headers?: Array<{ name: string; value: string }> };
};

type GmailTokenResponse = {
  access_token?: string;
  expires_in?: number;
};

const headerValue = (message: GmailMessage, name: string): string | undefined =>
  message.payload?.headers?.find((header) => header.name.toLowerCase() === name.toLowerCase())?.value;

const emailAddress = (value: string | undefined): string | undefined => {
  if (!value) return undefined;
  const bracketed = /<\s*([^<>\s]+@[^<>\s]+)\s*>/.exec(value)?.[1];
  const candidate = (bracketed ?? value).trim().replace(/^mailto:/i, "");
  return z.string().email().max(254).safeParse(candidate).success
    ? candidate.toLowerCase()
    : undefined;
};

const firstRecipient = (value: string | undefined): string | undefined => {
  if (!value) return undefined;
  const bracketed = /<\s*([^<>\s]+@[^<>\s]+)\s*>/.exec(value)?.[1];
  if (bracketed) return emailAddress(bracketed);
  for (const candidate of value.split(",")) {
    const parsed = emailAddress(candidate);
    if (parsed) return parsed;
  }
  return undefined;
};

const decodePart = (part: GmailPart): string => {
  if (!part.body?.data || part.filename) return "";
  return Buffer.from(part.body.data, "base64url").toString("utf8");
};

const messageBody = (part: GmailPart): string => {
  const candidates = [part, ...(part.parts ?? []).flatMap((child) => [child])];
  const nestedParts = (current: GmailPart): GmailPart[] =>
    (current.parts ?? []).flatMap((child) => [child, ...nestedParts(child)]);
  candidates.push(...nestedParts(part));
  const plain = candidates.find((candidate) => candidate.mimeType === "text/plain");
  const html = candidates.find((candidate) => candidate.mimeType === "text/html");
  const selected = plain ?? html;
  if (!selected) return "";
  const body = decodePart(selected);
  if (selected.mimeType !== "text/html") return body;
  return body
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

export const toGmailInboundEmail = (
  message: GmailMessage,
  inboxAddress: string,
): InboundEmail | null => {
  const inbox = inboxAddress.toLowerCase();
  const sender = emailAddress(headerValue(message, "From"));
  const recipient = firstRecipient(headerValue(message, "To")) ?? inbox;
  const body = message.payload ? messageBody(message.payload).trim() : "";
  if (!message.id || !sender || sender === inbox || !body) return null;

  const receivedTime = Number(message.internalDate);
  const receivedDate = Number.isFinite(receivedTime) ? new Date(receivedTime) : null;
  const receivedAt = receivedDate && !Number.isNaN(receivedDate.getTime())
    ? receivedDate.toISOString()
    : undefined;
  const digest = createHash("sha256")
    .update(inbox)
    .update("\n")
    .update(message.id)
    .digest("hex");
  const parsed = inboundEmailSchema.safeParse({
    id: `gmail:${digest}`,
    from: sender,
    to: recipient,
    subject: (headerValue(message, "Subject") || "(no subject)").slice(0, 500),
    text: body.slice(0, 30_000),
    ...(receivedAt ? { receivedAt } : {}),
  });
  return parsed.success ? parsed.data : null;
};

export const createGmailInboxTokenProvider = (
  config: Pick<AppConfig, "GMAIL_CLIENT_ID" | "GMAIL_CLIENT_SECRET" | "GMAIL_INBOX_REFRESH_TOKEN">,
  fetcher: typeof fetch = fetch,
) => {
  let cachedToken = "";
  let tokenExpiresAt = 0;

  return async (): Promise<string> => {
    if (cachedToken && Date.now() < tokenExpiresAt - 60_000) return cachedToken;
    const response = await fetcher("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.GMAIL_CLIENT_ID,
        client_secret: config.GMAIL_CLIENT_SECRET,
        refresh_token: config.GMAIL_INBOX_REFRESH_TOKEN,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`Gmail inbox token refresh failed with HTTP ${response.status}`);
    }
    const payload = await response.json() as GmailTokenResponse;
    if (!payload.access_token || !payload.expires_in) {
      throw new Error("Gmail inbox token response did not include a usable access token");
    }
    cachedToken = payload.access_token;
    tokenExpiresAt = Date.now() + payload.expires_in * 1000;
    return cachedToken;
  };
};

const gmailUrl = (url: string): URL => {
  const parsed = new URL(url);
  if (parsed.origin !== gmailOrigin) {
    throw new Error("Gmail returned a pagination URL outside the Gmail API origin");
  }
  return parsed;
};

export const startGmailInboxPolling = ({
  config,
  pool,
  queue,
  intervalMs = 30_000,
  fetcher = fetch,
}: {
  config: Pick<AppConfig, "GMAIL_CLIENT_ID" | "GMAIL_CLIENT_SECRET" | "GMAIL_INBOX_REFRESH_TOKEN" | "GMAIL_INBOX_ADDRESS">;
  pool: Pool;
  queue: Queue<InboundEmail>;
  intervalMs?: number;
  fetcher?: typeof fetch;
}): (() => Promise<void>) => {
  const getToken = createGmailInboxTokenProvider(config, fetcher);
  let polling = false;
  let stopped = false;
  let currentPoll: Promise<void> | undefined;

  const poll = async (): Promise<void> => {
    if (polling || stopped) return;
    polling = true;
    let lockClient;
    let lockAcquired = false;
    try {
      lockClient = await pool.connect();
      const lock = await lockClient.query<{ locked: boolean }>(
        "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
        [`gmail-inbox:${config.GMAIL_INBOX_ADDRESS.toLowerCase()}`],
      );
      if (!lock.rows[0]?.locked) return;
      lockAcquired = true;

      await lockClient.query(
        `INSERT INTO gmail_mail_sync (mailbox_address, last_received_at)
         VALUES ($1, now())
         ON CONFLICT (mailbox_address) DO NOTHING`,
        [config.GMAIL_INBOX_ADDRESS.toLowerCase()],
      );
      const state = await lockClient.query<{ last_received_at: Date }>(
        `SELECT last_received_at
         FROM gmail_mail_sync
         WHERE mailbox_address = $1`,
        [config.GMAIL_INBOX_ADDRESS.toLowerCase()],
      );
      const lastReceivedAt = state.rows[0]?.last_received_at;
      if (!lastReceivedAt) throw new Error("Gmail inbox sync checkpoint is missing");

      const pollStartedAt = new Date();
      const afterSeconds = Math.floor((lastReceivedAt.getTime() - 5 * 60_000) / 1000);
      const token = await getToken();
      let nextPageToken: string | undefined;
      let queued = 0;
      let inspected = 0;
      let skipped = 0;

      do {
        const listUrl = new URL(`${gmailApi}/users/me/messages`);
        listUrl.searchParams.set("maxResults", "100");
        listUrl.searchParams.set("q", `in:inbox after:${afterSeconds}`);
        if (nextPageToken) listUrl.searchParams.set("pageToken", nextPageToken);
        const listResponse = await fetcher(gmailUrl(listUrl.toString()), {
          headers: { authorization: `Bearer ${token}`, accept: "application/json" },
          signal: AbortSignal.timeout(30_000),
        });
        if (!listResponse.ok) {
          throw new Error(`Gmail inbox list request failed with HTTP ${listResponse.status}`);
        }
        const page = await listResponse.json() as {
          messages?: Array<{ id?: string }>;
          nextPageToken?: string;
        };
        for (const item of page.messages ?? []) {
          if (!item.id) continue;
          const messageResponse = await fetcher(
            `${gmailApi}/users/me/messages/${encodeURIComponent(item.id)}?format=full`,
            {
              headers: { authorization: `Bearer ${token}`, accept: "application/json" },
              signal: AbortSignal.timeout(30_000),
            },
          );
          if (messageResponse.status === 404) continue;
          if (!messageResponse.ok) {
            throw new Error(`Gmail message fetch failed with HTTP ${messageResponse.status}`);
          }
          const message = await messageResponse.json() as GmailMessage;
          inspected += 1;
          if (!message.labelIds?.includes("INBOX")) continue;
          const email = toGmailInboundEmail(message, config.GMAIL_INBOX_ADDRESS);
          if (!email) continue;
          if (isBulkMail({
            from: email.from,
            labelIds: message.labelIds,
            headers: {
              "List-Unsubscribe": headerValue(message, "List-Unsubscribe"),
              "List-Id": headerValue(message, "List-Id"),
              Precedence: headerValue(message, "Precedence"),
            },
          })) {
            skipped += 1;
            continue;
          }
          await queue.add("gmail-inbound", email, {
            jobId: email.id.replace(":", "_"),
          });
          queued += 1;
        }
        nextPageToken = page.nextPageToken;
      } while (nextPageToken && !stopped);

      await lockClient.query(
        `UPDATE gmail_mail_sync
         SET last_received_at = $2, updated_at = now()
         WHERE mailbox_address = $1`,
        [config.GMAIL_INBOX_ADDRESS.toLowerCase(), pollStartedAt],
      );
      logger.info({
        mailbox: config.GMAIL_INBOX_ADDRESS,
        inspected,
        queued,
        skipped,
      }, "Gmail inbox sync completed");
    } catch (error) {
      logger.error({ err: error, mailbox: config.GMAIL_INBOX_ADDRESS }, "Gmail inbox sync failed");
    } finally {
      if (lockClient) {
        try {
          if (lockAcquired) {
            await lockClient.query(
              "SELECT pg_advisory_unlock(hashtext($1))",
              [`gmail-inbox:${config.GMAIL_INBOX_ADDRESS.toLowerCase()}`],
            );
          }
        } finally {
          lockClient.release();
        }
      }
      polling = false;
    }
  };

  const startPoll = () => {
    if (polling || stopped) return;
    currentPoll = poll();
  };
  startPoll();
  const timer = setInterval(startPoll, intervalMs);
  return async () => {
    stopped = true;
    clearInterval(timer);
    await currentPoll;
  };
};
