/**
 * @module migrate
 * CLI migration entry point; reads DATABASE_URL and ordered SQL files, then persists schema changes and checksums.
 * Prints progress, closes its dedicated connection, and exits with an error on configuration, I/O, or SQL failures.
 */
import { loadEnvFile } from "node:process";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Running outside Next.js requires explicit env loading; existing process variables take precedence.
for (const file of [".env.local", ".env"]) {
  try { loadEnvFile(file); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
// Session-level advisory locks require a direct connection, not Neon's transaction pooler.
const migrationUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!migrationUrl) throw new Error("Set DATABASE_URL_UNPOOLED or DATABASE_URL before running migrations.");
const client = new pg.Client({ connectionString: migrationUrl });
try {
  await client.connect();
  // A session-level lock serializes migration runners; closing this client releases it even on failure.
  await client.query("SELECT pg_advisory_lock(6192026)");
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  // Resolve relative to this script so migration discovery does not depend on the working directory.
  const directory = fileURLToPath(new URL("../database/migrations/", import.meta.url));
  for (const name of (await readdir(directory)).filter(name => name.endsWith(".sql")).sort()) {
    const sql = await readFile(`${directory}/${name}`, "utf8");
    // Hashes include comments and whitespace: applied migrations must remain byte-for-byte unchanged.
    const checksum = createHash("sha256").update(sql).digest("hex");
    const existing = await client.query("SELECT checksum FROM schema_migrations WHERE name = $1", [name]);
    if (existing.rowCount) {
      if (existing.rows[0].checksum !== checksum) throw new Error(`Applied migration changed: ${name}`);
      continue;
    }
    // Commit the schema and its history record together so a failed migration can be retried safely.
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [name, checksum]);
      await client.query("COMMIT");
      console.log(`Applied ${name}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
  console.log("Database is up to date.");
} finally {
  await client.end();
}
