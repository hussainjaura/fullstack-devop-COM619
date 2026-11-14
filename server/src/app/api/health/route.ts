/**
 * @module api/health
 * Database readiness probe for deployment checks; failures remain generic to avoid exposing connection details.
 */
import { query } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";
// A cached readiness response could hide an outage after an earlier successful probe.
export const dynamic = "force-dynamic";

/**
 * Checks table availability as well as connectivity so an unmigrated database is not marked ready.
 * @returns 200 when users and likes tables can be queried, otherwise 503; catches database errors.
 */
export async function GET() {
  try {
    await query("SELECT 1 FROM users, recipe_likes LIMIT 0");
    return json({ status: "ok", database: "connected" });
  } catch {
    return json({ status: "unavailable", database: "unavailable" }, 503);
  }
}
