/**
 * @module comments
 * comments on recipes, reading is public but editing and deleting is only for whoever wrote it:
 */
import { randomUUID } from "node:crypto";
import { query } from "./db";
import { ApiError } from "./errors";
import { resolveRecipeUuid } from "./recipes";
import { listParams } from "./validation";
import { incrementLimit } from "./rate-limit";

// builds the same picture url as avatarUrl in profile.ts so comments can show it:
const avatarSql = `CASE WHEN u.avatar_updated_at IS NULL THEN NULL
  ELSE '/api/users/' || u.id || '/avatar?v=' || floor(extract(epoch FROM u.avatar_updated_at) * 1000)::bigint END`;

// same shape for every comment so the client always gets the author name and id:
const commentColumns = `c.id, c.body, c.created_at AS "createdAt", c.updated_at AS "updatedAt",
  json_build_object('id', u.id, 'name', u.name, 'avatarUrl', ${avatarSql}) AS author`;

/**
 * @param id - recipe numeric id or uuid:
 * @returns a bounded page and total, oldest first:
 */
export async function listComments(id: string, url = "http://local/comments") {
  const params = new URL(url).searchParams;
  for (const key of params.keys()) {
    if (key !== "page" && key !== "limit") throw new ApiError(400, "VALIDATION_ERROR", `Unknown query parameter: ${key}.`);
  }
  const { page, limit } = listParams(url);
  const recipeUuid = await resolveRecipeUuid(id);
  // One statement gives the page and count the same database snapshot.
  const result = await query<{ data: unknown[]; total: number }>(`SELECT
    (SELECT count(*)::int FROM recipe_comments WHERE recipe_id = $1) AS total,
    COALESCE((SELECT json_agg(items ORDER BY items."createdAt", items.id) FROM (
      SELECT ${commentColumns} FROM recipe_comments c JOIN users u ON u.id = c.user_id
      WHERE c.recipe_id = $1 ORDER BY c.created_at ASC, c.id ASC LIMIT $2 OFFSET $3
    ) items), '[]'::json) AS data`, [recipeUuid, limit, (page - 1) * limit]);
  const { data, total } = result.rows[0];
  return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

/**
 * @param id - recipe numeric id or uuid:
 * @param userId - comes from the session so nobody can post as someone else:
 * @param body - already checked by commentInput:
 * @returns the new comment:
 */
export async function addComment(id: string, userId: string, body: string) {
  await incrementLimit(`comment-post:${userId}`, 20);
  const recipeUuid = await resolveRecipeUuid(id);
  const commentId = randomUUID();
  // insert from a select so if the recipe got deleted in between nothing is added:
  const inserted = await query(`INSERT INTO recipe_comments (id, recipe_id, user_id, body)
    SELECT $1, r.id, $3, $4 FROM recipes r WHERE r.id = $2 RETURNING id`, [commentId, recipeUuid, userId, body]);
  if (!inserted.rowCount) throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
  return getComment(commentId);
}

/**
 * @param id - recipe numeric id or uuid:
 * @param commentId - comment uuid:
 * @param userId - only the writer of the comment can change it:
 * @param body - the new text:
 * @returns the updated comment, 404 if its not yours:
 */
export async function updateComment(id: string, commentId: string, userId: string, body: string) {
  const recipeUuid = await resolveRecipeUuid(id);
  const result = await query(`UPDATE recipe_comments SET body = $1, updated_at = now()
    WHERE id = $2 AND recipe_id = $3 AND user_id = $4 RETURNING id`, [body, commentId, recipeUuid, userId]);
  if (!result.rowCount) throw new ApiError(404, "NOT_FOUND", "Comment not found or you did not write it.");
  return getComment(commentId);
}

/**
 * @param id - recipe numeric id or uuid:
 * @param commentId - comment uuid:
 * @param userId - only the writer of the comment can delete it:
 */
export async function deleteComment(id: string, commentId: string, userId: string) {
  const recipeUuid = await resolveRecipeUuid(id);
  const result = await query("DELETE FROM recipe_comments WHERE id = $1 AND recipe_id = $2 AND user_id = $3 RETURNING id",
    [commentId, recipeUuid, userId]);
  if (!result.rowCount) throw new ApiError(404, "NOT_FOUND", "Comment not found or you did not write it.");
}

// reads one comment back with its author after a write:
async function getComment(commentId: string) {
  const result = await query(`SELECT ${commentColumns} FROM recipe_comments c JOIN users u ON u.id = c.user_id WHERE c.id = $1`, [commentId]);
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Comment not found.");
  return result.rows[0];
}
