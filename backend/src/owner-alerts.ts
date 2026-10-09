import type { Pool } from "pg";
import { logger } from "./logger.js";
import type { Mailer } from "./mailer.js";

type OwnerAlert = {
  id: string;
  entity_type: "order_inquiry" | "inbound_email";
  entity_id: string;
  recipient_email: string;
  subject: string;
  body_text: string;
  attempts: number;
};

export const processOwnerEmailAlerts = async (
  pool: Pool,
  mailer: Mailer,
  batchSize = 1,
): Promise<number> => {
  const claimed = await pool.query<OwnerAlert>(
    `WITH candidates AS (
       SELECT id
       FROM owner_email_alerts
       WHERE (status = 'pending' AND next_attempt_at <= now())
          OR (status = 'sending' AND locked_until <= now())
       ORDER BY created_at
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE owner_email_alerts AS alerts
     SET status = 'sending',
         attempts = alerts.attempts + 1,
         locked_until = now() + interval '2 minutes',
         updated_at = now()
     FROM candidates
     WHERE alerts.id = candidates.id
     RETURNING alerts.id,
               CASE WHEN alerts.inquiry_id IS NOT NULL THEN 'order_inquiry'
                    ELSE 'inbound_email' END AS entity_type,
               COALESCE(alerts.inquiry_id::text, alerts.inbound_email_id::text) AS entity_id,
               alerts.recipient_email, alerts.subject, alerts.body_text, alerts.attempts`,
    [batchSize],
  );

  for (const alert of claimed.rows) {
    try {
      await mailer.sendOwnerAlert({
        to: alert.recipient_email,
        subject: alert.subject,
        text: alert.body_text,
      });
      await pool.query(
        `UPDATE owner_email_alerts
         SET status = 'sent', sent_at = now(), locked_until = NULL,
             last_error = NULL, updated_at = now()
         WHERE id = $1 AND status = 'sending'`,
        [alert.id],
      );
      logger.info({
        entityId: alert.entity_id,
        entityType: alert.entity_type,
      }, "Owner email alert sent");
    } catch (error) {
      const retryDelaySeconds = Math.min(3600, 30 * 2 ** Math.min(alert.attempts - 1, 7));
      const nextStatus = alert.attempts >= 5 ? "failed" : "pending";
      const errorMessage = error instanceof Error ? error.message.slice(0, 1000) : "Unknown email delivery error";
      await pool.query(
        `UPDATE owner_email_alerts
         SET status = $2, next_attempt_at = now() + ($3::double precision * interval '1 second'),
             locked_until = NULL, last_error = $4, updated_at = now()
         WHERE id = $1 AND status = 'sending'`,
        [alert.id, nextStatus, retryDelaySeconds, errorMessage],
      );
      logger.error({
        err: error,
        entityId: alert.entity_id,
        entityType: alert.entity_type,
        attempt: alert.attempts,
        willRetry: nextStatus === "pending",
      }, "Owner email alert delivery failed");
    }
  }
  return claimed.rows.length;
};

export const startOwnerEmailAlertPolling = ({
  pool,
  mailer,
  intervalMs = 5_000,
}: {
  pool: Pool;
  mailer: Mailer;
  intervalMs?: number;
}): (() => Promise<void>) => {
  let active = false;
  let stopped = false;
  let currentPoll: Promise<void> | undefined;

  const poll = async () => {
    if (active || stopped) return;
    active = true;
    currentPoll = processOwnerEmailAlerts(pool, mailer)
      .then(() => undefined)
      .catch((error: unknown) => {
        logger.error({ err: error }, "Could not process owner email alert outbox");
      })
      .finally(() => {
        active = false;
      });
    await currentPoll;
  };

  void poll();
  const timer = setInterval(() => void poll(), intervalMs);
  return async () => {
    stopped = true;
    clearInterval(timer);
    await currentPoll;
  };
};
