/**
 * @module recipes
 * Persistence rules shared by public recipe browsing, author actions, and private saved lists.
 */
import { randomUUID } from "node:crypto";
import { query, transaction } from "./db";
import { ApiError } from "./errors";
import { listParams, type RecipeInput } from "./validation";

const summaryColumns = `r.public_id::double precision AS id, r.id AS uuid, r.title, r.description, r.prep_minutes AS "prepMinutes",
  r.cook_minutes AS "cookMinutes", (r.prep_minutes + r.cook_minutes) AS "totalMinutes",
  (r.prep_minutes + r.cook_minutes) AS time, r.servings, initcap(r.difficulty) AS difficulty, r.tags, r.image_url AS "imageUrl",
  r.created_at AS "createdAt", r.updated_at AS "updatedAt", r.visibility,
  COALESCE(r.source_author_name, u.name) AS author,
  json_build_object('id', COALESCE(r.source_author_id, u.id::text), 'name', COALESCE(r.source_author_name, u.name)) AS "authorDetails",
  r.source_dataset AS "sourceDataset", r.source_recipe_id AS "sourceRecipeId",
  r.source_category AS "recipeCategory", r.source_rating AS rating, r.source_review_count AS "reviewCount",
  r.source_published_at AS "sourcePublishedAt", r.source_yield AS "recipeYield"`;

/**
 * @param viewerParameter - Internally generated SQL placeholder, never client input.
 * @returns SQL for public counts and viewer state; does not execute it.
 */
function likeColumns(viewerParameter: string) {
  return `(SELECT count(*)::int FROM recipe_likes l WHERE l.recipe_id = r.id) AS "likeCount",
    EXISTS (SELECT 1 FROM recipe_likes l WHERE l.recipe_id = r.id AND l.user_id = ${viewerParameter}::uuid) AS "likedByMe"`;
}

// Public camelCase fields map to an allowlist of database identifiers for PATCH.
const columns: Record<keyof RecipeInput, string> = {
  title: "title", description: "description", ingredients: "ingredients", instructions: "instructions",
  prepMinutes: "prep_minutes", cookMinutes: "cook_minutes", servings: "servings",
  difficulty: "difficulty", tags: "tags", imageUrl: "image_url",
  visibility: "visibility"
};

/**
 * Exposes a recipe and its author's display identity while keeping email private.
 * @param id - Validated numeric public ID or internal recipe UUID.
 * @param viewerId - Optional authenticated account for personalized like state.
 * @returns The full public recipe; reads only.
 * @throws {ApiError} 404 if absent; database failures propagate.
 */
export async function getRecipe(id: string, viewerId?: string) {
  const databaseId = await resolveRecipeUuid(id);
  const result = await query(`SELECT ${summaryColumns}, ${likeColumns("$2")}, r.ingredients, r.instructions, r.source_data AS "sourceData"
    FROM recipes r JOIN users u ON u.id = r.author_id
    WHERE r.id = $1
      AND ((r.visibility = 'public' AND NOT ('private' = ANY(r.tags))) OR r.author_id = $2::uuid)`,
    [databaseId, viewerId ?? null]);
  // someone elses private recipe just looks like it doesnt exist, works for the visibility column and the old private tag:
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
  return result.rows[0];
}

/**
 * @param id - Validated numeric public ID or legacy UUID.
 * @returns Internal UUID; reads the database only for numeric input.
 * @throws {ApiError} 404 when a numeric ID does not resolve.
 */
export async function resolveRecipeUuid(id: string): Promise<string> {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return id;
  const result = await query<{ id: string }>("SELECT id FROM recipes WHERE public_id = $1", [id]);
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
  return result.rows[0].id;
}

/**
 * Combines public filters with trusted account restrictions for private lists.
 * @param url - Absolute URL with optional filters and pagination.
 * @param scope - Server-derived author/saved-by restriction, never trusted from a body.
 * @param viewerId - Optional authenticated account for personalized like state.
 * @returns Recipe summaries and counts from one database snapshot.
 * @throws {ApiError} 400 for invalid filters; database failures propagate.
 */
export async function listRecipes(url: string, scope?: { authorId?: string; savedBy?: string }, viewerId?: string) {
  const params = listParams(url);
  const where: string[] = [];
  const values: unknown[] = [];
  /**
   * Maintains bound-value positions as optional filters are appended.
   * @param sql - Trusted SQL fragment with one ? placeholder.
   * @param value - Value bound separately from the SQL text.
   * @returns Nothing; changes this request's where and values arrays.
   */
  function add(sql: string, value: unknown) {
    values.push(value);
    // replaceAll so one value can be used twice, the search needs it for the title check too:
    where.push(sql.replaceAll("?", `$${values.length}`));
  }
  add("(r.visibility = 'public' OR r.author_id = ?::uuid)", viewerId ?? null);
  // full text search only matches whole words so typing "chick" found nothing, the title check catches half typed words:
  if (params.q) add("(r.search_document @@ plainto_tsquery('english', ?) OR r.title ILIKE '%' || ? || '%')", params.q);
  if (params.tag) add("r.tags @> ARRAY[?]::text[]", params.tag);
  if (params.difficulty) add("r.difficulty = ?", params.difficulty);
  if (params.maxTime !== undefined) add("r.prep_minutes + r.cook_minutes <= ?", params.maxTime);
  if (params.authorId) add("r.author_id = ?", params.authorId);
  if (scope?.authorId) add("r.author_id = ?", scope.authorId);
  if (scope?.savedBy) add("EXISTS (SELECT 1 FROM favorites f WHERE f.recipe_id = r.id AND f.user_id = ?)", scope.savedBy);
  // recipes with the private tag only show up for the person who made them, no db change needed:
  if (viewerId) add("(NOT ('private' = ANY(r.tags)) OR r.author_id = ?)", viewerId);
  else where.push("NOT ('private' = ANY(r.tags))");
  const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
  // Fixed SQL fragments only; sort the complete result before applying pagination.
  const order = params.sort === "quickest"
    ? "r.prep_minutes + r.cook_minutes ASC, r.created_at DESC, r.id DESC"
    : "r.created_at DESC, r.id DESC";
  // One statement gives the count and page a consistent database snapshot, including empty pages.
  const result = await query<{ data: unknown[]; total: number }>(`
    SELECT
      (SELECT count(*)::int FROM recipes r ${filter}) AS total,
      COALESCE((SELECT json_agg(page) FROM (
        SELECT ${summaryColumns}, ${likeColumns(`$${values.length + 3}`)} FROM recipes r JOIN users u ON u.id = r.author_id
        ${filter} ORDER BY ${order}
        LIMIT $${values.length + 1} OFFSET $${values.length + 2}
      ) page), '[]'::json) AS data
  `, [...values, params.limit, (params.page - 1) * params.limit, viewerId ?? null]);
  return {
    data: result.rows[0].data,
    pagination: { page: params.page, limit: params.limit, total: result.rows[0].total, totalPages: Math.ceil(result.rows[0].total / params.limit) }
  };
}

/**
 * Takes ownership from the session so clients cannot impersonate another author.
 * @param authorId - Authenticated account UUID.
 * @param input - Complete validated recipe fields.
 * @returns The public recipe after insertion and a separate read.
 * @throws {Error} Database failures propagate; a concurrent deletion can cause a 404 on reload.
 */
export async function createRecipe(authorId: string, input: RecipeInput) {
  const id = randomUUID();

  await query(`INSERT INTO recipes (id, author_id, title, description, ingredients, instructions,
    prep_minutes, cook_minutes, servings, difficulty, tags, image_url, visibility)
    VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13)`,
  [id, authorId, input.title, input.description, JSON.stringify(input.ingredients), input.instructions,
    input.prepMinutes, input.cookMinutes, input.servings, input.difficulty, input.tags,
    input.imageUrl, input.visibility]);
  return getRecipe(id, authorId);
}

/**
 * Enforces ownership inside the write and preserves every omitted PATCH field.
 * @param id - Validated numeric public ID or internal recipe UUID.
 * @param authorId - Authenticated account UUID.
 * @param input - Nonempty validated patch; arrays replace existing arrays.
 * @returns The reloaded recipe after saving changes and the update timestamp.
 * @throws {ApiError} 404 for missing/non-owned recipes; database failures propagate.
 */
export async function updateRecipe(id: string, authorId: string, input: Partial<RecipeInput>) {
  const databaseId = await resolveRecipeUuid(id);
  const entries = Object.entries(input) as [keyof RecipeInput, RecipeInput[keyof RecipeInput]][];
  const values = entries.map(([key, value]) => key === "ingredients" ? JSON.stringify(value) : value);
  // Column names come exclusively from the fixed mapping, never from untrusted SQL text.
  const assignments = entries.map(([key], index) => `${columns[key]} = $${index + 1}${key === "ingredients" ? "::jsonb" : ""}`);
  const result = await query(`UPDATE recipes SET ${assignments.join(", ")}, updated_at = now()
    WHERE id = $${values.length + 1} AND author_id = $${values.length + 2} RETURNING id`, [...values, databaseId, authorId]);
  if (!result.rowCount) throw new ApiError(404, "NOT_FOUND", "Recipe not found or you do not own it.");
  // TODO: Use a transaction or RETURNING projection if the response must reflect exactly this write.
  return getRecipe(databaseId, authorId);
}

/**
 * Deletes only an owned recipe; foreign-key cascades remove its saved references.
 * @param id - Validated numeric public ID or internal recipe UUID.
 * @param authorId - Authenticated account UUID.
 * @returns Resolves without a value after deletion.
 * @throws {ApiError} 404 for missing/non-owned recipes; database failures propagate.
 */
export async function deleteRecipe(id: string, authorId: string) {
  const databaseId = await resolveRecipeUuid(id);
  const result = await query("DELETE FROM recipes WHERE id = $1 AND author_id = $2 RETURNING id", [databaseId, authorId]);
  if (!result.rowCount) throw new ApiError(404, "NOT_FOUND", "Recipe not found or you do not own it.");
}

/**
 * Makes repeated saves safe while guarding against concurrent recipe deletion.
 * @param id - Validated numeric public ID or internal recipe UUID.
 * @param userId - Authenticated account UUID.
 * @returns Resolves without a value once the favorite exists; may insert a row.
 * @throws {ApiError} 404 for an absent recipe; database failures propagate.
 */
export async function saveRecipe(id: string, userId: string) {
  const databaseId = await resolveRecipeUuid(id);
  // An explicit transaction and key-share lock keep deletion from racing the existence check.
  const { transaction } = await import("./db");
  /**
   * Holds the recipe against deletion until its favorite insert has completed.
   * @param client - Transaction-owned connection required to retain the row lock.
   * @returns Resolves without a value after saving; 404/SQL failures reject and trigger rollback.
   */
  await transaction(async client => {
    const exists = await client.query(
      `SELECT id FROM recipes
        WHERE id = $1
        AND (visibility = 'public' OR author_id = $2::uuid)
        FOR SHARE`,
      [databaseId, userId]
    );
    if (!exists.rowCount) throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
    await client.query("INSERT INTO favorites (user_id, recipe_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, databaseId]);
  });
}

/**
 * Treats an absent favorite as success so clients can retry safely.
 * @param id - Validated numeric public ID or internal recipe UUID.
 * @param userId - Authenticated account UUID; cannot remove another user's favorite.
 * @returns Resolves without a value; deletes a matching row if present.
 * @throws {Error} Database failures propagate.
 */
export async function unsaveRecipe(id: string, userId: string) {
  // Resolving inside DELETE makes a removed numeric recipe a successful no-op, including retries.
  if (/^\d+$/.test(id)) {
    await query("DELETE FROM favorites WHERE user_id = $1 AND recipe_id = (SELECT id FROM recipes WHERE public_id = $2)", [userId, id]);
  } else {
    await query("DELETE FROM favorites WHERE user_id = $1 AND recipe_id = $2", [userId, id]);
  }
}

/** Authenticated callers can set only their own like. Repeated operations are safe.
 * A key-share lock prevents recipe deletion between checking existence and writing.
 * Both methods return 404 for missing recipes, whether addressed by numeric ID or UUID.
 * @param id - Validated numeric public ID or internal recipe UUID.
 * @param userId - Authenticated account whose like may change.
 * @param liked - True to insert a like; false to remove it.
 * @returns Resolves after committing the mutation; database errors propagate.
 */
export async function setRecipeLike(id: string, userId: string, liked: boolean): Promise<void> {
  const databaseId = await resolveRecipeUuid(id);
  await transaction(async client => {
    const exists = await client.query(
      `SELECT id FROM recipes
        WHERE id = $1
        AND (visibility = 'public' OR author_id = $2::uuid)
        FOR SHARE`,
      [databaseId, userId]
    );
    if (!exists.rowCount) throw new ApiError(404, "NOT_FOUND", "Recipe not found.");
    if (liked) {
      await client.query("INSERT INTO recipe_likes (user_id, recipe_id) VALUES ($1, $2) ON CONFLICT (user_id, recipe_id) DO NOTHING", [userId, databaseId]);
    } else {
      await client.query("DELETE FROM recipe_likes WHERE user_id = $1 AND recipe_id = $2", [userId, databaseId]);
    }
  });
}
