/**
 * @module api/recipes
 * Public collection browsing and authenticated creation; validation and persistence live in shared services.
 */
import { optionalUser, requireUser } from "@/lib/auth";
import { endpoint, json, readJson } from "@/lib/http";
import { createRecipe, listRecipes } from "@/lib/recipes";
import { recipeInput } from "@/lib/validation";

export const runtime = "nodejs";
/**
 * Allows public discovery while enforcing bounded pagination and validated filters.
 * @param request - Request URL containing optional list filters.
 * @returns 200 with summaries and pagination; validation/database failures become error responses.
 */
export const GET = endpoint(async (request: Request) => {
  const user = await optionalUser(request);
  return json(await listRecipes(request.url, undefined, user?.id));
});
/**
 * Derives ownership from the session before creating any recipe.
 * @param request - Authenticated request with a JSON recipe body.
 * @returns 201 with the stored recipe and Location header; failures become error responses.
 */
export const POST = endpoint(async (request: Request) => {
  const user = await requireUser(request);
  const recipe = await createRecipe(user.id, recipeInput(await readJson(request)));
  const response = json({ data: recipe }, 201);
  response.headers.set("Location", `/api/recipes/${recipe.id}`);
  return response;
});
