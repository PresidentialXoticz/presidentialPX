import type { Pool } from "pg";

export const writeAuditEvent = async (
  pool: Pool,
  event: {
    eventType: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, string | number | boolean | null>;
  },
): Promise<void> => {
  await pool.query(
    `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4::jsonb)
     ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
    [
      event.eventType,
      event.entityType,
      event.entityId,
      JSON.stringify(event.metadata ?? {}),
    ],
  );
};
