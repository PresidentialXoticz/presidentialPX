import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { Worker } from "bullmq";
import { getConfig, isMicrosoft365Configured } from "./config.js";
import { createDatabase } from "./database.js";
import { writeAuditEvent } from "./audit.js";
import { createReplyDraft } from "./agent.js";
import { logger } from "./logger.js";
import { inboundEmailSchema } from "./inbound-email.js";
import { createInboundQueue, createQueueConnection, inboundQueueName } from "./queue.js";
import { startMicrosoft365InboxPolling } from "./microsoft-graph.js";

const config = getConfig();
const database = createDatabase(config);
const redis = createQueueConnection(config);
if (!config.ANTHROPIC_API_KEY) {
  throw new Error("ANTHROPIC_API_KEY must be configured before starting the reply-drafting worker");
}
const anthropic = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
const inboundQueue = createInboundQueue(redis);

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
      if (!inboundId) throw new Error("Inbound email was neither inserted nor found");
      const existingDraft = await database.pool.query<{ id: string }>(
        `SELECT id FROM email_reply_drafts WHERE inbound_email_id = $1`,
        [inboundId],
      );
      if (existingDraft.rowCount) {
        const draftId = existingDraft.rows[0]?.id;
        if (draftId) {
          await writeAuditEvent(database.pool, {
            eventType: "reply.draft_created",
            entityType: "email_reply_draft",
            entityId: draftId,
            metadata: { status: "pending_review" },
          });
        }
        logger.info({ jobId: job.id }, "Inbound email already has a reply draft");
        return;
      }
    }
    await writeAuditEvent(database.pool, {
      eventType: "email.received",
      entityType: "inbound_email",
      entityId: inboundId,
      metadata: { source: "signed_webhook" },
    });

    try {
      const bodyText = await createReplyDraft({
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
           (id, inbound_email_id, recipient_email, subject, body_text)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (inbound_email_id) DO NOTHING
         RETURNING id`,
        [draftId, inboundId, email.from, `Re: ${email.subject}`.slice(0, 500), bodyText],
      );
      if (draft.rows[0]) {
        await writeAuditEvent(database.pool, {
          eventType: "reply.draft_created",
          entityType: "email_reply_draft",
          entityId: draftId,
          metadata: { status: "pending_review" },
        });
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

const shutdown = async (signal: string) => {
  logger.info({ signal }, "Shutting down worker");
  stopMicrosoft365Polling();
  await Promise.all([worker.close(), inboundQueue.close(), redis.quit(), database.close()]);
  process.exit(0);
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
