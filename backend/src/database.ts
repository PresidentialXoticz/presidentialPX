import pg from "pg";
import type { AppConfig } from "./config.js";

const { Pool } = pg;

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
    async close(): Promise<void> {
      await Promise.all([
        pool.end(),
        contextPool?.end() ?? Promise.resolve(),
      ]);
    },
  };
};

export type Database = ReturnType<typeof createDatabase>;
