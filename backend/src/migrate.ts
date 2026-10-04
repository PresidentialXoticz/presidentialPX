import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { getConfig } from "./config.js";
import { createDatabase } from "./database.js";
import { logger } from "./logger.js";

const database = createDatabase(getConfig());
const migrationsDirectory = resolve(process.cwd(), "migrations");
const migrationPattern = /^\d+_[a-z0-9_-]+\.sql$/i;

try {
  const migrationFiles = (await readdir(migrationsDirectory))
    .filter((file) => migrationPattern.test(file))
    .sort((left, right) => left.localeCompare(right));
  if (!migrationFiles.length) throw new Error("No SQL migration files were found");

  const client = await database.pool.connect();
  let lockAcquired = false;
  try {
    await client.query("SELECT pg_advisory_lock(736249105)");
    lockAcquired = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    for (const file of migrationFiles) {
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE version = $1",
        [file],
      );
      if (applied.rowCount) {
        logger.info({ migration: file }, "Database migration already applied");
        continue;
      }

      const migration = await readFile(resolve(migrationsDirectory, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(migration);
        await client.query(
          "INSERT INTO schema_migrations (version) VALUES ($1)",
          [file],
        );
        await client.query("COMMIT");
        logger.info({ migration: file }, "Database migration applied");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    try {
      if (lockAcquired) await client.query("SELECT pg_advisory_unlock(736249105)");
    } finally {
      client.release();
    }
  }
  logger.info("Database schema is up to date");
} catch (error) {
  logger.error({ err: error }, "Database migration failed");
  process.exitCode = 1;
} finally {
  await database.close();
}
