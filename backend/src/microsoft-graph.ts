import { createHash } from "node:crypto";
import type { Queue } from "bullmq";
import type { Pool } from "pg";
import type { AppConfig } from "./config.js";
import type { InboundEmail } from "./inbound-email.js";
import { inboundEmailSchema } from "./inbound-email.js";
import { logger } from "./logger.js";

const graphOrigin = "https://graph.microsoft.com";
const graphApi = `${graphOrigin}/v1.0`;

type GraphMessage = {
  id: string;
  internetMessageId?: string | null;
  from?: { emailAddress?: { address?: string } };
  toRecipients?: Array<{ emailAddress?: { address?: string } }>;
  subject?: string | null;
  body?: { contentType?: string; content?: string };
  receivedDateTime?: string;
  "@removed"?: unknown;
};

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
};

const toText = (content: string, contentType: string | undefined): string => {
  if (contentType?.toLowerCase() !== "html") return content;
  return content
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

export const toMicrosoft365InboundEmail = (
  message: GraphMessage,
  inboxAddress: string,
): InboundEmail | null => {
  if (message["@removed"]) return null;
  const sender = message.from?.emailAddress?.address?.trim().toLowerCase();
  const body = toText(message.body?.content ?? "", message.body?.contentType).trim();
  if (!sender || sender === inboxAddress.toLowerCase() || !body) return null;

  const stableMessageId = message.internetMessageId?.trim() || message.id;
  const digest = createHash("sha256")
    .update(inboxAddress.toLowerCase())
    .update("\n")
    .update(stableMessageId)
    .digest("hex");
  const email = inboundEmailSchema.safeParse({
    id: `ms365:${digest}`,
    from: sender,
    to: inboxAddress,
    subject: (message.subject || "(no subject)").slice(0, 500),
    text: body.slice(0, 30_000),
    ...(message.receivedDateTime ? { receivedAt: message.receivedDateTime } : {}),
  });
  return email.success ? email.data : null;
};

const assertGraphUrl = (url: string): URL => {
  const parsed = new URL(url);
  if (parsed.origin !== graphOrigin) {
    throw new Error("Microsoft Graph returned a pagination URL outside the Graph API origin");
  }
  return parsed;
};

export const createMicrosoftGraphTokenProvider = (
  config: Pick<AppConfig, "MS365_TENANT_ID" | "MS365_CLIENT_ID" | "MS365_CLIENT_SECRET">,
  fetcher: typeof fetch = fetch,
) => {
  let cachedToken = "";
  let tokenExpiresAt = 0;

  return async (): Promise<string> => {
    if (cachedToken && Date.now() < tokenExpiresAt - 60_000) return cachedToken;
    const response = await fetcher(
      `https://login.microsoftonline.com/${encodeURIComponent(config.MS365_TENANT_ID)}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.MS365_CLIENT_ID,
          client_secret: config.MS365_CLIENT_SECRET,
          scope: "https://graph.microsoft.com/.default",
          grant_type: "client_credentials",
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) {
      throw new Error(`Microsoft identity token request failed with HTTP ${response.status}`);
    }
    const payload = await response.json() as TokenResponse;
    if (!payload.access_token || !payload.expires_in) {
      throw new Error("Microsoft identity token response did not include a usable access token");
    }
    cachedToken = payload.access_token;
    tokenExpiresAt = Date.now() + payload.expires_in * 1000;
    return cachedToken;
  };
};

export const startMicrosoft365InboxPolling = ({
  config,
  pool,
  queue,
  intervalMs = 60_000,
  fetcher = fetch,
}: {
  config: Pick<AppConfig, "MS365_TENANT_ID" | "MS365_CLIENT_ID" | "MS365_CLIENT_SECRET" | "MS365_INBOX_ADDRESS">;
  pool: Pool;
  queue: Queue<InboundEmail>;
  intervalMs?: number;
  fetcher?: typeof fetch;
}): (() => void) => {
  const getToken = createMicrosoftGraphTokenProvider(config, fetcher);
  let polling = false;
  let stopped = false;

  const poll = async (): Promise<void> => {
    if (polling || stopped) return;
    polling = true;
    let lockClient;
    let lockAcquired = false;
    try {
      lockClient = await pool.connect();
      const lock = await lockClient.query<{ locked: boolean }>(
        "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
        [`ms365-inbox:${config.MS365_INBOX_ADDRESS.toLowerCase()}`],
      );
      if (!lock.rows[0]?.locked) return;
      lockAcquired = true;

      await lockClient.query(`
        CREATE TABLE IF NOT EXISTS microsoft_365_mail_sync (
          mailbox_address TEXT PRIMARY KEY,
          initial_sync_started_at TIMESTAMPTZ NOT NULL,
          delta_link TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
      await lockClient.query(
        `INSERT INTO microsoft_365_mail_sync (mailbox_address, initial_sync_started_at)
         VALUES ($1, now())
         ON CONFLICT (mailbox_address) DO NOTHING`,
        [config.MS365_INBOX_ADDRESS.toLowerCase()],
      );
      const state = await lockClient.query<{
        initial_sync_started_at: Date;
        delta_link: string | null;
        updated_at: Date;
      }>(
        `SELECT initial_sync_started_at, delta_link, updated_at
         FROM microsoft_365_mail_sync
         WHERE mailbox_address = $1`,
        [config.MS365_INBOX_ADDRESS.toLowerCase()],
      );
      let syncState = state.rows[0];
      if (!syncState) throw new Error("Microsoft 365 inbox sync state is missing");

      const initialUrl = new URL(
        `${graphApi}/users/${encodeURIComponent(config.MS365_INBOX_ADDRESS)}/mailFolders/inbox/messages/delta`,
      );
      initialUrl.searchParams.set(
        "$select",
        "id,internetMessageId,from,toRecipients,subject,body,receivedDateTime",
      );
      initialUrl.searchParams.set(
        "$filter",
        `receivedDateTime ge ${syncState.initial_sync_started_at.toISOString()}`,
      );
      let nextUrl = syncState.delta_link ?? initialUrl.toString();
      let nextDeltaLink: string | undefined;
      let queued = 0;
      const token = await getToken();

      while (nextUrl) {
        const pageUrl = assertGraphUrl(nextUrl);
        const response = await fetcher(pageUrl, {
          headers: {
            authorization: `Bearer ${token}`,
            accept: "application/json",
            Prefer: 'outlook.body-content-type="text"',
          },
          signal: AbortSignal.timeout(30_000),
        });
        if (response.status === 410 && syncState.delta_link) {
          await lockClient.query(
            `UPDATE microsoft_365_mail_sync
             SET initial_sync_started_at = updated_at, delta_link = NULL
             WHERE mailbox_address = $1`,
            [config.MS365_INBOX_ADDRESS.toLowerCase()],
          );
          syncState = {
            initial_sync_started_at: syncState.updated_at,
            delta_link: null,
            updated_at: syncState.updated_at,
          };
          nextUrl = initialUrl.toString();
          continue;
        }
        if (!response.ok) {
          throw new Error(`Microsoft Graph inbox request failed with HTTP ${response.status}`);
        }
        const page = await response.json() as {
          value?: GraphMessage[];
          "@odata.nextLink"?: string;
          "@odata.deltaLink"?: string;
        };
        if (!Array.isArray(page.value)) {
          throw new Error("Microsoft Graph inbox response did not include a message collection");
        }
        for (const message of page.value) {
          const email = toMicrosoft365InboundEmail(message, config.MS365_INBOX_ADDRESS);
          if (!email) continue;
          await queue.add("microsoft-365-inbound", email, {
            jobId: email.id.replace(":", "_"),
          });
          queued += 1;
        }
        if (page["@odata.nextLink"]) {
          nextUrl = page["@odata.nextLink"];
        } else {
          nextDeltaLink = page["@odata.deltaLink"];
          nextUrl = "";
        }
      }

      if (!nextDeltaLink && !syncState.delta_link) {
        throw new Error("Microsoft Graph inbox sync did not return a delta checkpoint");
      }
      if (nextDeltaLink) {
        await lockClient.query(
          `UPDATE microsoft_365_mail_sync
           SET delta_link = $2, updated_at = now()
           WHERE mailbox_address = $1`,
          [config.MS365_INBOX_ADDRESS.toLowerCase(), nextDeltaLink],
        );
      }
      logger.info({ mailbox: config.MS365_INBOX_ADDRESS, queued }, "Microsoft 365 inbox sync completed");
    } catch (error) {
      logger.error({ err: error, mailbox: config.MS365_INBOX_ADDRESS }, "Microsoft 365 inbox sync failed");
    } finally {
      if (lockClient) {
        try {
          if (lockAcquired) {
            await lockClient.query(
              "SELECT pg_advisory_unlock(hashtext($1))",
              [`ms365-inbox:${config.MS365_INBOX_ADDRESS.toLowerCase()}`],
            );
          }
        } finally {
          lockClient.release();
        }
      }
      polling = false;
    }
  };

  void poll();
  const timer = setInterval(() => void poll(), intervalMs);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
};
