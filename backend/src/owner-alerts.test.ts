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
            design_object_key: "order-inquiries/inquiry-1/design.pdf",
            design_file_name: "design.pdf",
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
  const loadDesignAttachment = async (objectKey: string, fileName: string) => {
    assert.equal(objectKey, "order-inquiries/inquiry-1/design.pdf");
    assert.equal(fileName, "design.pdf");
    return {
      filename: fileName,
      content: Buffer.from("sample design"),
      contentType: "application/octet-stream",
    };
  };

  assert.equal(await processOwnerEmailAlerts(
    pool as never,
    mailer as never,
    loadDesignAttachment,
  ), 1);
  assert.deepEqual(sent, [{
    to: "owner@example.com",
    subject: "New request",
    text: "Order details",
    attachments: [{
      filename: "design.pdf",
      content: Buffer.from("sample design"),
      contentType: "application/octet-stream",
    }],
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
            design_object_key: null,
            design_file_name: null,
          }],
        };
      }
      return { rows: [], rowCount: 1 };
    },
  };
  const mailer = {
    sendOwnerAlert: async () => { throw new Error("provider unavailable"); },
  };

  assert.equal(await processOwnerEmailAlerts(
    pool as never,
    mailer as never,
    async () => {
      throw new Error("Inbound email should not load an order design");
    },
  ), 1);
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
            design_object_key: null,
            design_file_name: null,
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

  assert.equal(await processOwnerEmailAlerts(
    pool as never,
    mailer as never,
    async () => {
      throw new Error("Inbound email should not load an order design");
    },
  ), 1);
  assert.equal(failureUpdate?.values?.[1], "failed");
});

test("retries an order alert when its private design file cannot be loaded", async () => {
  let failureUpdate: { sql: string; values?: unknown[] } | undefined;
  let delivered = false;
  const pool = {
    query: async (sql: string) => {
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
            design_object_key: "order-inquiries/inquiry-1/design.pdf",
            design_file_name: "design.pdf",
          }],
        };
      }
      failureUpdate = { sql };
      return { rows: [], rowCount: 1 };
    },
  };
  const mailer = {
    sendOwnerAlert: async () => { delivered = true; },
  };

  assert.equal(await processOwnerEmailAlerts(
    pool as never,
    mailer as never,
    async () => { throw new Error("design storage unavailable"); },
  ), 1);
  assert.equal(delivered, false);
  assert.match(failureUpdate?.sql ?? "", /next_attempt_at = now\(\)/);
});
