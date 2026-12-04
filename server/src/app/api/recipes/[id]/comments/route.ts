/** comments on one recipe: anyone can read them and logged in users can post one: */
import { requireUser } from "@/lib/auth";
import { addComment, listComments } from "@/lib/comments";
import { endpoint, json, readJson } from "@/lib/http";
import { commentInput, recipeId } from "@/lib/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

/** lists the comments oldest first, no login needed: */
export const GET = endpoint(async (request: Request, context: Context) => {
  return json(await listComments(recipeId((await context.params).id), request.url));
});

/** posts a comment as the logged in user, the author always comes from the session: */
export const POST = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  const id = recipeId((await context.params).id);
  return json({ data: await addComment(id, user.id, commentInput(await readJson(request))) }, 201);
});
