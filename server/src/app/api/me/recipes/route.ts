/**
 * @module api/me/recipes
 * Current-author collection route; adds a trusted session restriction to the shared recipe search.
 */
import { requireUser } from "@/lib/auth";
import { endpoint, json } from "@/lib/http";
import { listRecipes } from "@/lib/recipes";

export const runtime = "nodejs";
/**
 * Prevents query parameters from expanding the result beyond the signed-in author's recipes.
 * @param request - Session-bearing request with optional list filters.
 * @returns 200 with scoped summaries and pagination; validation/auth/database failures become error responses.
 */
export const GET = endpoint(async (request: Request) => {
  const user = await requireUser(request);
  return json(await listRecipes(request.url, { authorId: user.id }, user.id));
});
