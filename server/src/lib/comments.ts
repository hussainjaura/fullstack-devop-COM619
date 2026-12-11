/**
 * Comments are accessible only when the viewer can access the recipe.
 * Editing and deleting also require ownership of the comment.
 */
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { transaction } from "./db";
import { ApiError } from "./errors";
import { resolveRecipeUuid } from "./recipes";

const avatarSql = `CASE WHEN u.avatar_updated_at IS NULL THEN NULL
  ELSE '/api/users/' || u.id || '/avatar?v=' ||
  floor(extract(epoch FROM u.avatar_updated_at) * 1000)::bigint END`;

const commentColumns = `c.id, c.body, c.created_at AS "createdAt",
  c.updated_at AS "updatedAt",
  json_build_object('id', u.id, 'name', u.name,
    'avatarUrl', ${avatarSql}) AS author`;

// keep the privacy check and comment operation in the same transaction:
async function withVisibleRecipe<T>(
  id: string,
  viewerId: string | undefined,
  work: (client: PoolClient, recipeUuid: string) => Promise<T>
): Promise<T> {
  const recipeUuid = await resolveRecipeUuid(id);

  return transaction(async client => {
    const recipe = await client.query(
      `SELECT id FROM recipes
        WHERE id = $1
        AND (visibility = 'public' OR author_id = $2::uuid)
        FOR SHARE`,
      [recipeUuid, viewerId ?? null]
    );

    if (!recipe.rowCount) {
      throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
    }

    return work(client, recipeUuid);
  });
}

export async function listComments(id: string, viewerId?: string) {
  return withVisibleRecipe(id, viewerId, async (client, recipeUuid) => {
    const result = await client.query(
      `SELECT ${commentColumns}
       FROM recipe_comments c JOIN users u ON u.id = c.user_id
       WHERE c.recipe_id = $1
       ORDER BY c.created_at ASC, c.id ASC`,
      [recipeUuid]
    );
    return result.rows;
  });
}

export async function addComment(
  id: string,
  userId: string,
  body: string
) {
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