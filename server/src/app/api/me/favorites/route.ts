/**
 * @module api/me/favorites
 * Private saved-recipe collection; the session determines whose saved list can be read.
 */
import { requireUser } from "@/lib/auth";
import { endpoint, json } from "@/lib/http";
import { listRecipes } from "@/lib/recipes";

export const runtime = "nodejs";
/**
 * Keeps saved lists private even though each recipe's content is public.
 * @param request - Session-bearing request with optional list filters.
 * @returns 200 with saved summaries and pagination; validation/auth/database failures become error responses.
 */
export const GET = endpoint(async (request: Request) => {
  const user = await requireUser(request);
  return json(await listRecipes(request.url, { savedBy: user.id }, user.id));
});
