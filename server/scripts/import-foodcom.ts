/** Idempotently imports the Food.com CSV in bounded transactions; source cell contents are always data. */
import { loadEnvFile } from "node:process";
import { createReadStream } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { csvRecords, mapRecipeRow } from "../src/lib/recipe-import.ts";

for (const file of [".env.local", ".env"]) {
  try { loadEnvFile(file); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
const dryRun = process.argv.includes("--dry-run");
const inputPath = process.argv.slice(2).find(arg => arg !== "--dry-run");
if (!inputPath) throw new Error('Usage: npm run db:import-foodcom -- "C:\\path\\to\\recipes.csv" [--dry-run]');
if (!dryRun && !process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before importing the recipe dataset.");

const columns = ["id", "author_id", "title", "description", "ingredients", "instructions", "prep_minutes", "cook_minutes", "servings", "difficulty", "tags", "image_url", "source_dataset", "source_recipe_id", "source_author_id", "source_author_name", "source_published_at", "source_category", "source_rating", "source_review_count", "source_yield", "source_data"];
const sourceAuthorId = "00000000-0000-4000-8000-000000000619";
const client = process.env.DATABASE_URL ? new pg.Client({ connectionString: process.env.DATABASE_URL, statement_timeout: 120000 }) : null;
let imported = 0;
let skipped = 0;
let validRows = 0;
let batch: ReturnType<typeof mapRecipeRow>[] = [];

/**
 * Persists the current batch atomically and clears it only after a successful commit.
 * @returns Resolves without a value; updates imported counts and may log progress.
 * @throws On SQL failure after attempting rollback; previous batches remain committed.
 */
async function writeBatch() {
  if (!batch.length) return;
  const fields = batch.flatMap(recipe => recipe ? [
    randomUUID(), sourceAuthorId, recipe.title, recipe.description, JSON.stringify(recipe.ingredients), recipe.instructions,
    recipe.prepMinutes, recipe.cookMinutes, recipe.servings, recipe.difficulty, recipe.tags, recipe.imageUrl,
    "food.com", recipe.sourceId, recipe.sourceAuthorId, recipe.sourceAuthorName, recipe.publishedAt,
    recipe.sourceData.RecipeCategory ?? null, recipe.rating, recipe.reviewCount === null ? null : Math.trunc(recipe.reviewCount),
    recipe.recipeYield, JSON.stringify(recipe.sourceData)
  ] : []);
  const rowSql = batch.flatMap((recipe, rowIndex) => recipe ? [
    `(${columns.map((_, colIndex) => `$${rowIndex * columns.length + colIndex + 1}${[4, 21].includes(colIndex) ? "::jsonb" : ""}`).join(",")})`
  ] : []);
  const updates = ["title", "description", "ingredients", "instructions", "prep_minutes", "cook_minutes", "servings", "difficulty", "tags", "image_url", "source_author_id", "source_author_name", "source_published_at", "source_category", "source_rating", "source_review_count", "source_yield", "source_data"]
    .map(column => `${column} = EXCLUDED.${column}`).join(", ");
  if (!client) throw new Error("A database connection is required to write batches.");
  await client.query("BEGIN");
  try {
    await client.query(`INSERT INTO recipes (${columns.join(",")}) VALUES ${rowSql.join(",")}
      ON CONFLICT (source_dataset, source_recipe_id) WHERE source_dataset IS NOT NULL AND source_recipe_id IS NOT NULL
      DO UPDATE SET ${updates}, updated_at = now()`, fields);
    await client.query("COMMIT");
    imported += rowSql.length;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  batch = [];
  if (imported % 10000 === 0) console.log(`Imported ${imported} dataset rows.`);
}

if (!dryRun) await client!.connect();
try {
  const stream = createReadStream(inputPath, { highWaterMark: 1024 * 1024 });
  const records = csvRecords(stream);
  const first = await records.next();
  if (first.done) throw new Error("CSV is empty.");
  const headers = first.value.map(value => value.trim());
  if (!headers.includes("RecipeId") || !headers.includes("Name")) throw new Error("CSV must contain RecipeId and Name columns.");
  for await (const cells of records) {
    if (cells.length !== headers.length) throw new Error(`CSV record has ${cells.length} fields; expected ${headers.length}.`);
    const mapped = mapRecipeRow(headers, cells);
    if (!mapped) { skipped++; continue; }
    validRows++;
    if (dryRun) continue;
    batch.push(mapped);
    if (batch.length >= 500) await writeBatch();
  }
  await writeBatch();
  if (dryRun) console.log(`Dry run finished. Valid rows: ${validRows}; skipped: ${skipped}; no database was changed.`);
  else {
    const count = await client!.query("SELECT count(*)::bigint AS count FROM recipes WHERE source_dataset = 'food.com'");
    console.log(`Import finished. Rows processed: ${imported}; skipped: ${skipped}; dataset rows in database: ${count.rows[0].count}.`);
  }
} finally {
  await client?.end();
}
