/**
 * @module cleanup
 * Manual maintenance CLI; reads DATABASE_URL and removes expired sessions and auth-rate-limit records.
 * Prints deletion counts and closes its connection; configuration, env-file, and database failures propagate.
 */
import { loadEnvFile } from "node:process";
import pg from "pg";

// Match the migration CLI's environment precedence; a missing optional env file is not an error.
for (const file of [".env.local", ".env"]) {
  try { loadEnvFile(file); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first.");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  // Expiry is also enforced during authentication; cleanup reclaims storage rather than revoking active users.
  const sessions = await client.query("DELETE FROM sessions WHERE expires_at <= now()");
  const limits = await client.query("DELETE FROM auth_rate_limits WHERE reset_at <= now()");
  console.log(`Removed ${sessions.rowCount} expired sessions and ${limits.rowCount} expired rate limits.`);
} finally {
  await client.end();
}
