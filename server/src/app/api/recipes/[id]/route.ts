/**
 * @module api/recipes/[id]
 * Individual recipe routes; reads are public and all writes require ownership enforced by recipes.ts.
 */
import { optionalUser, requireUser } from "@/lib/auth";
import { endpoint, json, readJson } from "@/lib/http";
import { deleteRecipe, getRecipe, updateRecipe } from "@/lib/recipes";
import { recipeId, recipeInput } from "@/lib/validation";

export const runtime = "nodejs";
// Next.js supplies dynamic route parameters asynchronously; handlers await them before validating IDs.
type Context = { params: Promise<{ id: string }> };

/**
 * Returns full recipe content while exposing only the author's public identity.
 * @param request - Optional session determines the viewer's likedByMe flag.
 * @param context - Promised route params containing the recipe ID.
 * @returns 200 with a recipe, or a validation/not-found/database error response.
 */
export const GET = endpoint(async (request: Request, context: Context) => {
  const user = await optionalUser(request);
  return json({ data: await getRecipe(recipeId((await context.params).id), user?.id) });
});
/**
 * Accepts partial changes without resetting omitted recipe fields.
 * @param request - Authenticated request containing a nonempty JSON patch.
 * @param context - Promised route params containing the recipe ID.
 * @returns 200 after saving; missing/non-owned recipes yield 404 and other failures become error responses.
 */
export const PATCH = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  const id = recipeId((await context.params).id);
  return json({ data: await updateRecipe(id, user.id, recipeInput(await readJson(request), true)) });
});
/**
 * Removes an owned recipe and lets database cascades clean up saved references.
 * @param request - Request carrying the author's session.
 * @param context - Promised route params containing the recipe ID.
 * @returns 204 after deletion; missing/non-owned recipes yield 404 and other failures become error responses.
 */
export const DELETE = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  await deleteRecipe(recipeId((await context.params).id), user.id);
  return new Response(null, { status: 204 });
});
