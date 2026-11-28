/** edit or delete one comment, only the person who wrote it can do either: */
import { requireUser } from "@/lib/auth";
import { deleteComment, updateComment } from "@/lib/comments";
import { endpoint, json, readJson } from "@/lib/http";
import { commentInput, recipeId, uuid } from "@/lib/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; commentId: string }> };

/** changes the text of your own comment, someone elses gives a 404: */
export const PATCH = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  const params = await context.params;
  const body = commentInput(await readJson(request));
  return json({ data: await updateComment(recipeId(params.id), uuid(params.commentId), user.id, body) });
});

/** deletes your own comment: */
export const DELETE = endpoint(async (request: Request, context: Context) => {
  const user = await requireUser(request);
  const params = await context.params;
  await deleteComment(recipeId(params.id), uuid(params.commentId), user.id);
  return new Response(null, { status: 204 });
});
