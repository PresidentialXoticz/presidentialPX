import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { Worker } from "bullmq";
import { getConfig, isGmailInboxConfigured, isMicrosoft365Configured } from "./config.js";
import { createDatabase } from "./database.js";
import { writeAuditEvent } from "./audit.js";
import { createReplyDraft } from "./agent.js";
import { logger } from "./logger.js";
import { inboundEmailSchema } from "./inbound-email.js";
import { createInboundQueue, createQueueConnection, inboundQueueName } from "./queue.js";
import { startMicrosoft365InboxPolling } from "./microsoft-graph.js";
import { startGmailInboxPolling } from "./gmail-inbox.js";
import { getImmediateFinancialAttention, isAlwaysAlertSender, isQuietAlertSender } from "./email-attention.js";
import { classifyEmail, shouldDraftEmail, type EmailClassification } from "./email-classification.js";

const config = getConfig();
const database = createDatabase(config);
const redis = createQueueConnection(config);
if (!config.ANTHROPIC_API_KEY) {
  throw new Error("ANTHROPIC_API_KEY must be configured before starting the reply-drafting worker");
}
const anthropic = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
const inboundQueue = createInboundQueue(redis);

const queueInboundOwnerAlert = async ({
  inboundId,
  inbound,
  category,
  reason,
}: {
  inboundId: string;
  inbound: { from: string; subject: string; text: string };
  category: string;
  reason: string;
}) => {
  if (!config.OWNER_ALERT_EMAIL) return;
  if (isQuietAlertSender(inbound.from)) {
    logger.info({ inboundId, category }, "Skipped owner attention alert for a quiet sender");
    return;
  }
  const excerpt = inbound.text.slice(0, 1200);
  await database.pool.query(
    `INSERT INTO owner_email_alerts
       (id, inbound_email_id, recipient_email, subject, body_text)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (inbound_email_id) DO NOTHING`,
    [
      randomUUID(),
      inboundId,
      config.OWNER_ALERT_EMAIL,
      `Owner attention: ${inbound.subject}`.replace(/[\r\n]+/g, " ").slice(0, 200),
      [
        "An inbound business message needs owner review. No reply has been sent.",
        "",
        `Attention category: ${category}`,
        `Reason: ${reason}`,
        "",
        `From: ${inbound.from}`,
        `Subject: ${inbound.subject}`,
        "",
        "Message excerpt:",
        excerpt,
        "",
        "Review the related message and any available reply draft using the authenticated admin API.",
        `Inbound message ID: ${inboundId}`,
      ].join("\n"),
    ],
  );
  logger.info({ inboundId, category }, "Queued owner attention alert");
};

const worker = new Worker(
  inboundQueueName,
  async (job) => {
    const email = inboundEmailSchema.parse(job.data);
    const receivedAt = email.receivedAt ?? new Date().toISOString();

    const inserted = await database.pool.query<{
      id: string;
    }>(
      `INSERT INTO inbound_emails
         (provider_message_id, sender_email, recipient_email, subject, body_text, received_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (provider_message_id) DO NOTHING
       RETURNING id`,
      [email.id, email.from, email.to, email.subject, email.text, receivedAt],
    );
    let inboundId = inserted.rows[0]?.id;
    if (!inboundId) {
      const existing = await database.pool.query<{ id: string }>(
        `SELECT id FROM inbound_emails WHERE provider_message_id = $1`,
        [email.id],
      );
      inboundId = existing.rows[0]?.id;
    }
    if (!inboundId) throw new Error("Inbound email was neither inserted nor found");
    let classification = await database.pool.query<{ category: EmailClassification["category"] | "unclassified"; reason: string }>(
      "SELECT category, reason FROM email_classifications WHERE inbound_email_id = $1",
      [inboundId],
    );
    if (!classification.rows[0]) {
      const result = await classifyEmail({ client: anthropic, model: config.ANTHROPIC_MODEL, email });
      await database.pool.query(
        `INSERT INTO email_classifications (inbound_email_id, category, reason)
         VALUES ($1, $2, $3) ON CONFLICT (inbound_email_id) DO NOTHING`,
        [inboundId, result.category, result.reason],
      );
      classification = await database.pool.query<{ category: EmailClassification["category"] | "unclassified"; reason: string }>(
        "SELECT category, reason FROM email_classifications WHERE inbound_email_id = $1",
        [inboundId],
      );
    }
    const classified = classification.rows[0];
    if (!classified) throw new Error("Inbound email classification is missing");
    if (!shouldDraftEmail(classified.category)) {
      await writeAuditEvent(database.pool, {
        eventType: "email.received",
        entityType: "inbound_email",
        entityId: inboundId,
        metadata: { source: email.id.startsWith("gmail:") ? "gmail_poll" : email.id.startsWith("ms365:") ? "microsoft_graph_poll" : "email_webhook" },
      });
      logger.info({ inboundId, category: classified.category }, "Inbound email retained for review without drafting");
      return;
    }
    const financialReason = classified.category === "financial"
      ? classified.reason
      : getImmediateFinancialAttention(email);
    if (financialReason) {
      await queueInboundOwnerAlert({
        inboundId,
        inbound: email,
        category: "financial_proposition",
        reason: financialReason,
      });
    }
    if (classified.category === "owner_attention") {
      await queueInboundOwnerAlert({
        inboundId,
        inbound: email,
        category: "other_owner_decision",
        reason: classified.reason,
      });
    } else if (!financialReason && isAlwaysAlertSender(email.from)) {
      await queueInboundOwnerAlert({
        inboundId,
        inbound: email,
        category: "known_business_sender",
        reason: "Message from a business sender that always needs owner review.",
      });
    }
    if (!inserted.rows[0]) {
      const existingDraft = await database.pool.query<{
        id: string;
        owner_attention_category: string | null;
        owner_attention_reason: string | null;
      }>(
        `SELECT id, owner_attention_category, owner_attention_reason
         FROM email_reply_drafts
         WHERE inbound_email_id = $1 AND status = 'pending_review'`,
        [inboundId],
      );
      if (existingDraft.rowCount) {
        const draft = existingDraft.rows[0];
        if (draft) {
          await writeAuditEvent(database.pool, {
            eventType: "reply.draft_created",
            entityType: "email_reply_draft",
            entityId: draft.id,
            metadata: { status: "pending_review" },
          });
          if (draft.owner_attention_category && draft.owner_attention_reason && !financialReason) {
            await queueInboundOwnerAlert({
              inboundId,
              inbound: email,
              category: draft.owner_attention_category,
              reason: draft.owner_attention_reason,
            });
          }
        }
        logger.info({ jobId: job.id }, "Inbound email already has a reply draft");
        return;
      }
    }
    await writeAuditEvent(database.pool, {
      eventType: "email.received",
      entityType: "inbound_email",
      entityId: inboundId,
      metadata: {
        source: email.id.startsWith("gmail:")
          ? "gmail_poll"
          : email.id.startsWith("ms365:")
            ? "microsoft_graph_poll"
            : "email_webhook",
      },
    });

    try {
      const result = await createReplyDraft({
        client: anthropic,
        model: config.ANTHROPIC_MODEL,
        email,
        getBusinessContext: () => database.getBusinessContext(),
        lookupCustomerInquiries: (senderEmail) =>
          database.getCustomerInquiriesByEmail(senderEmail),
      });
      const draftId = randomUUID();
      const draft = await database.pool.query<{ id: string }>(
        `INSERT INTO email_reply_drafts
           (id, inbound_email_id, recipient_email, subject, body_text,
            owner_attention_category, owner_attention_reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (inbound_email_id) DO NOTHING
         RETURNING id`,
        [
          draftId,
          inboundId,
          email.from,
          `Re: ${email.subject}`.slice(0, 500),
          result.draftText,
          result.ownerAttention?.category ?? null,
          result.ownerAttention?.reason ?? null,
        ],
      );
      if (draft.rows[0]) {
        await writeAuditEvent(database.pool, {
          eventType: "reply.draft_created",
          entityType: "email_reply_draft",
          entityId: draftId,
          metadata: { status: "pending_review" },
        });
        if (result.ownerAttention && !financialReason) {
          await queueInboundOwnerAlert({
            inboundId,
            inbound: email,
            category: result.ownerAttention.category,
            reason: result.ownerAttention.reason,
          });
        }
        logger.info({ inboundId, draftId }, "Reply draft created for human review");
      }
    } catch (error) {
      await writeAuditEvent(database.pool, {
        eventType: "reply.draft_failed",
        entityType: "inbound_email_attempt",
        entityId: `${inboundId}:${job.attemptsMade + 1}`,
        metadata: { inboundEmailId: inboundId, attempt: job.attemptsMade + 1 },
      });
      throw error;
    }
  },
  {
    connection: redis,
    concurrency: 3,
    limiter: { max: 30, duration: 60_000 },
  },
);

worker.on("completed", (job) => {
  logger.info({ jobId: job.id }, "Inbound message processing completed");
});
worker.on("failed", (job, error) => {
  logger.error({ jobId: job?.id, err: error }, "Inbound message processing failed");
});

logger.info({ concurrency: 3 }, "Inbound email worker started");

const stopMicrosoft365Polling = isMicrosoft365Configured(config)
  ? startMicrosoft365InboxPolling({
      config,
      pool: database.pool,
      queue: inboundQueue,
    })
  : () => {};
if (!isMicrosoft365Configured(config)) {
  logger.info("Microsoft 365 inbox polling is not configured");
}
const stopGmailInboxPolling = isGmailInboxConfigured(config)
  ? startGmailInboxPolling({
      config,
      pool: database.pool,
      queue: inboundQueue,
    })
  : () => {};
if (!isGmailInboxConfigured(config)) {
  logger.info("Gmail inbox polling is not configured");
}

const shutdown = async (signal: string) => {
  logger.info({ signal }, "Shutting down worker");
  stopMicrosoft365Polling();
  await stopGmailInboxPolling();
  await Promise.all([worker.close(), inboundQueue.close(), redis.quit(), database.close()]);
  process.exit(0);
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
