/**
 * @module api/health
 * Database readiness probe for deployment checks; failures remain generic to avoid exposing connection details.
 */
import { query } from "../../../lib/db";
import { json } from "../../../lib/http";

export const runtime = "nodejs";
// A cached readiness response could hide an outage after an earlier successful probe.
export const dynamic = "force-dynamic";

/**
 * Checks table availability as well as connectivity so an unmigrated database is not marked ready.
 * @returns 200 when required account, recipe and comment schema is present; otherwise 503.
 */
export async function GET() {
  try {
    await query(`SELECT u.bio, u.avatar, u.avatar_type, u.avatar_updated_at,
      c.body, c.created_at, c.updated_at
      FROM users u, recipe_likes, recipe_comments c, sessions, auth_rate_limits LIMIT 0`);
    return json({ status: "ok", database: "connected" });
  } catch {
    return json({ status: "unavailable", database: "unavailable" }, 503);
  }
}
