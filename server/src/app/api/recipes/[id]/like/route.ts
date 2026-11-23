/** Cookie-authenticated like mutations; ownership comes from the session, never the body. */
import { requireUser } from "@/lib/auth";
import { endpoint } from "@/lib/http";
import { setRecipeLike } from "@/lib/recipes";
import { recipeId } from "@/lib/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

/**
 * Adds one like for the signed-in user; retries cannot add duplicates.
 * @param request - Request carrying a session and same-origin headers.
 * @param context - Asynchronous recipe route parameters.
 * @returns A 204 response after persistence, or a structured error from endpoint().
 */
export const PUT = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  await setRecipeLike(recipeId((await context.params).id), user.id, true);
  return new Response(null, { status: 204 });
});

/**
 * Removes only the signed-in user's like; an already-unliked recipe succeeds.
 * @param request - Request carrying a session and same-origin headers.
 * @param context - Asynchronous recipe route parameters.
 * @returns A 204 response after persistence, or a structured error from endpoint().
 */
export const DELETE = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  await setRecipeLike(recipeId((await context.params).id), user.id, false);
  return new Response(null, { status: 204 });
});
