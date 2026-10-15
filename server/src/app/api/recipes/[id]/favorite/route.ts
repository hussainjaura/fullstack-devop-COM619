/**
 * @module api/recipes/[id]/favorite
 * Private saved-recipe mutations; repeatable PUT/DELETE operations simplify client retries.
 */
import { requireUser } from "@/lib/auth";
import { endpoint } from "@/lib/http";
import { saveRecipe, unsaveRecipe } from "@/lib/recipes";
import { recipeId } from "@/lib/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
/**
 * Adds only the current user's favorite; saving twice still produces one database row.
 * @param request - Request with an authenticated session.
 * @param context - Promised route params containing the recipe ID.
 * @returns 204 once saved; a missing recipe yields 404 and other failures become error responses.
 */
export const PUT = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  await saveRecipe(recipeId((await context.params).id), user.id);
  return new Response(null, { status: 204 });
});
/**
 * Allows removal retries after a favorite or its recipe has already disappeared.
 * @param request - Request with an authenticated session.
 * @param context - Promised route params containing the recipe ID.
 * @returns 204 after removing any matching favorite; validation/auth/database failures become error responses.
 */
export const DELETE = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  await unsaveRecipe(recipeId((await context.params).id), user.id);
  return new Response(null, { status: 204 });
});
