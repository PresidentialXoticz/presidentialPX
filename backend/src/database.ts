import pg from "pg";
import type { AppConfig } from "./config.js";

const { Pool } = pg;

export type CustomerInquirySummary = {
  id: string;
  receivedAt: string;
  orderType: string;
  garment: string;
  quantity: number;
  color: string;
  sizeDetails: string;
  rushOrder: boolean;
};

export const createDatabase = (config: AppConfig) => {
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const contextPool = config.BUSINESS_CONTEXT_DATABASE_URL
    ? new Pool({
        connectionString: config.BUSINESS_CONTEXT_DATABASE_URL,
        max: 3,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      })
    : null;

  return {
    pool,
    async getBusinessContext(): Promise<string[]> {
      if (!contextPool) return [];
      const result = await contextPool.query<{ label: string; content: string }>(
        `SELECT label, left(content, 1000) AS content
         FROM business_context
         WHERE enabled = TRUE
         ORDER BY label
         LIMIT 20`,
      );
      return result.rows.map(({ label, content }) => `${label}: ${content}`);
    },
    async getCustomerInquiriesByEmail(email: string): Promise<CustomerInquirySummary[]> {
      const result = await pool.query<{
        id: string;
        received_at: Date;
        order_type: string;
        garment: string;
        quantity: number;
        color: string;
        size_details: string;
        rush_order: boolean;
      }>(
        `SELECT id, received_at, order_type, garment, quantity, color, size_details, rush_order
         FROM order_inquiries
         WHERE lower(customer_email) = lower($1)
         ORDER BY received_at DESC
         LIMIT 5`,
        [email],
      );
      return result.rows.map((row) => ({
        id: row.id,
        receivedAt: row.received_at.toISOString(),
        orderType: row.order_type,
        garment: row.garment,
        quantity: row.quantity,
        color: row.color,
        sizeDetails: row.size_details,
        rushOrder: row.rush_order,
      }));
    },
    async close(): Promise<void> {
      await Promise.all([
        pool.end(),
        contextPool?.end() ?? Promise.resolve(),
      ]);
    },
  };
};

export type Database = ReturnType<typeof createDatabase>;
