import assert from "node:assert/strict";
import test from "node:test";
import { processOwnerEmailAlerts } from "./owner-alerts.js";

test("marks an owner alert sent after delivery", async () => {
  const queries: Array<{ sql: string; values?: unknown[] }> = [];
  const pool = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push({ sql, values });
      if (sql.includes("RETURNING alerts.id")) {
        return {
          rows: [{
            id: "alert-1",
            entity_type: "order_inquiry",
            entity_id: "inquiry-1",
            recipient_email: "owner@example.com",
            subject: "New request",
            body_text: "Order details",
            attempts: 1,
          }],
        };
      }
      return { rows: [], rowCount: 1 };
    },
  };
  const sent: unknown[] = [];
  const mailer = {
    sendOwnerAlert: async (message: unknown) => { sent.push(message); },
  };

  assert.equal(await processOwnerEmailAlerts(pool as never, mailer as never), 1);
  assert.deepEqual(sent, [{
    to: "owner@example.com",
    subject: "New request",
    text: "Order details",
  }]);
  assert.match(queries[1].sql, /status = 'sent'/);
});

test("schedules a retry after owner alert delivery fails", async () => {
  const queries: Array<{ sql: string; values?: unknown[] }> = [];
  const pool = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push({ sql, values });
      if (sql.includes("RETURNING alerts.id")) {
        return {
          rows: [{
            id: "alert-1",
            entity_type: "inbound_email",
            entity_id: "inbound-1",
            recipient_email: "owner@example.com",
            subject: "New request",
            body_text: "Order details",
            attempts: 1,
          }],
        };
      }
      return { rows: [], rowCount: 1 };
    },
  };
  const mailer = {
    sendOwnerAlert: async () => { throw new Error("provider unavailable"); },
  };

  assert.equal(await processOwnerEmailAlerts(pool as never, mailer as never), 1);
  assert.match(queries[1].sql, /next_attempt_at = now\(\)/);
  assert.equal(queries[1].values?.[1], "pending");
  assert.equal(queries[1].values?.[3], "provider unavailable");
});

test("marks an alert failed after its final delivery attempt", async () => {
  let failureUpdate: { sql: string; values?: unknown[] } | undefined;
  const pool = {
    query: async (sql: string, values?: unknown[]) => {
      if (sql.includes("RETURNING alerts.id")) {
        return {
          rows: [{
            id: "alert-1",
            entity_type: "inbound_email",
            entity_id: "inbound-1",
            recipient_email: "owner@example.com",
            subject: "Owner attention",
            body_text: "Please review",
            attempts: 5,
          }],
        };
      }
      failureUpdate = { sql, values };
      return { rows: [], rowCount: 1 };
    },
  };
  const mailer = {
    sendOwnerAlert: async () => { throw new Error("provider unavailable"); },
  };

  assert.equal(await processOwnerEmailAlerts(pool as never, mailer as never), 1);
  assert.equal(failureUpdate?.values?.[1], "failed");
});
