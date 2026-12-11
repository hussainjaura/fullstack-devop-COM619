/**
 * @module comments
 * Comments are accessible only when the viewer can access the recipe.
 * Reading is public for public recipes, editing and deleting is only for whoever wrote it.
 */
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { query, transaction } from "./db";
import { ApiError } from "./errors";
import { resolveRecipeUuid } from "./recipes";
import { listParams } from "./validation";
import { incrementLimit } from "./rate-limit";

// builds the same picture url as avatarUrl in profile.ts so comments can show it:
const avatarSql = `CASE WHEN u.avatar_updated_at IS NULL THEN NULL
  ELSE '/api/users/' || u.id || '/avatar?v=' ||
  floor(extract(epoch FROM u.avatar_updated_at) * 1000)::bigint END`;

// same shape for every comment so the client always gets the author name and id:
const commentColumns = `c.id, c.body, c.created_at AS "createdAt",
  c.updated_at AS "updatedAt",
  json_build_object('id', u.id, 'name', u.name,
    'avatarUrl', ${avatarSql}) AS author`;

// same privacy rule as recipes.ts, private by the visibility column or the old private tag:
const visibleSql = `id = $1 AND ((visibility = 'public' AND NOT ('private' = ANY(tags))) OR author_id = $2::uuid)`;

// keep the privacy check and comment operation in the same transaction:
async function withVisibleRecipe<T>(
  id: string,
  viewerId: string | undefined,
  work: (client: PoolClient, recipeUuid: string) => Promise<T>
): Promise<T> {
  const recipeUuid = await resolveRecipeUuid(id);

  return transaction(async client => {
    const recipe = await client.query(
      `SELECT id FROM recipes WHERE ${visibleSql} FOR SHARE`,
      [recipeUuid, viewerId ?? null]
    );

    if (!recipe.rowCount) {
      throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
    }

    return work(client, recipeUuid);
  });
}

/**
 * @param id - recipe numeric id or uuid:
 * @param url - request url, only page and limit are allowed:
 * @param viewerId - logged in user if there is one, so you can see comments on your own private recipe:
 * @returns a bounded page and total, oldest first:
 */
export async function listComments(id: string, url = "http://local/comments", viewerId?: string) {
  const params = new URL(url).searchParams;
  for (const key of params.keys()) {
    if (key !== "page" && key !== "limit") throw new ApiError(400, "VALIDATION_ERROR", `Unknown query parameter: ${key}.`);
  }
  const { page, limit } = listParams(url);
  const recipeUuid = await resolveRecipeUuid(id);
  // someone elses private recipe has no comments to read, it just looks like it doesnt exist:
  const visible = await query(`SELECT id FROM recipes WHERE ${visibleSql}`, [recipeUuid, viewerId ?? null]);
  if (!visible.rows.length) throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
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
export async function addComment(
  id: string,
  userId: string,
  body: string
) {
  await incrementLimit(`comment-post:${userId}`, 20);
  return withVisibleRecipe(id, userId, async (client, recipeUuid) => {
    const commentId = randomUUID();

    await client.query(
      `INSERT INTO recipe_comments (id, recipe_id, user_id, body)
        VALUES ($1, $2, $3, $4)`,
      [commentId, recipeUuid, userId, body]
    );

    return getComment(client, commentId);
  });
}

export async function updateComment(
  id: string,
  commentId: string,
  userId: string,
  body: string
) {
  return withVisibleRecipe(id, userId, async (client, recipeUuid) => {
    const result = await client.query(
      `UPDATE recipe_comments SET body = $1, updated_at = now()
        WHERE id = $2 AND recipe_id = $3 AND user_id = $4
        RETURNING id`,
      [body, commentId, recipeUuid, userId]
    );

    if (!result.rowCount) {
      throw new ApiError(
        404, "NOT_FOUND", "Comment not found or you did not write it."
      );
    }

    return getComment(client, commentId);
  });
}

export async function deleteComment(
  id: string,
  commentId: string,
  userId: string
) {
  return withVisibleRecipe(id, userId, async (client, recipeUuid) => {
    const result = await client.query(
      `DELETE FROM recipe_comments
        WHERE id = $1 AND recipe_id = $2 AND user_id = $3
        RETURNING id`,
      [commentId, recipeUuid, userId]
    );

    if (!result.rowCount) {
      throw new ApiError(
        404, "NOT_FOUND", "Comment not found or you did not write it."
      );
    }
  });
}

// reads one comment back with its author after a write:
async function getComment(client: PoolClient, commentId: string) {
  const result = await client.query(
    `SELECT ${commentColumns}
      FROM recipe_comments c JOIN users u ON u.id = c.user_id
      WHERE c.id = $1`,
    [commentId]
  );

  if (!result.rows[0]) {
    throw new ApiError(404, "NOT_FOUND", "Comment not found.");
  }

  return result.rows[0];
}
