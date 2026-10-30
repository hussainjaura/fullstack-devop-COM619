/** Streaming CSV and Food.com export normalization used by the one-time dataset importer. */
import { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";

/** Reads CSV records without splitting quoted commas or embedded newlines. */
export async function* csvRecords(stream: Readable): AsyncGenerator<string[]> {
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;
  let first = true;
  const decoder = new StringDecoder("utf8");
  for await (const chunk of stream) {
    for (const char of decoder.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))) {
      if (first) { first = false; if (char === "\uFEFF") continue; }
      if (quoted) {
        if (char === '"') { quoted = false; afterQuote = true; }
        else field += char;
      } else if (char === "\r") {
        // CRLF is one record delimiter; LF below completes the row.
        continue;
      } else if (afterQuote && char === '"') {
        field += '"'; quoted = true; afterQuote = false;
      } else if (afterQuote && char === ",") {
        row.push(field); field = ""; afterQuote = false;
      } else if (afterQuote && (char === "\n" || char === "\r")) {
        row.push(field); field = ""; afterQuote = false;
        yield row; row = [];
      } else if (char === '"' && field.length === 0) quoted = true;
      else if (char === ",") { row.push(field); field = ""; }
      else if (char === "\n" || char === "\r") {
        row.push(field); field = "";
        yield row; row = [];
      } else field += char;
    }
  }
  for (const char of decoder.end()) {
    if (quoted) field += char;
    else if (char === "\n") { row.push(field); field = ""; yield row; row = []; }
    else if (char !== "\r") field += char;
  }
  if (quoted) throw new Error("CSV ended inside a quoted field.");
  if (field.length || row.length || afterQuote) { row.push(field); yield row; }
}

/** Parses the R-style character vectors used by the source export; all values remain untrusted data. */
export function parseRVector(value: string): (string | null)[] {
  const input = value.trim();
  if (!input || input === "NA") return [];
  if (!input.startsWith("c(") || !input.endsWith(")")) return [input];
  const result: (string | null)[] = [];
  let i = 2;
  while (i < input.length && input[i] !== ")") {
    while (/[\s,]/.test(input[i] ?? "")) i++;
    if (input[i] === ")") break;
    if (input.slice(i, i + 2) === "NA") { result.push(null); i += 2; continue; }
    if (input[i] !== '"') throw new Error(`Malformed R vector near: ${input.slice(Math.max(0, i - 20), i + 60)}`);
    i++;
    let item = "";
    while (i < input.length - 1 && input[i] !== '"') {
      if (input[i] === "\\") {
        i++;
        const escaped = input[i++];
        item += escaped === "n" ? "\n" : escaped === "r" ? "\r" : escaped === "t" ? "\t" : escaped ?? "";
      } else item += input[i++];
    }
    if (input[i] !== '"') throw new Error("Malformed quoted string in R vector.");
    i++;
    result.push(item);
  }
  return result;
}

const scalar = (value: string | null | undefined): string | null => !value || value === "NA" ? null : value;
const numberValue = (value: string | null | undefined): number | null => {
  const normalized = scalar(value);
  if (normalized === null) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
};
function durationMinutes(value: string | null | undefined): number {
  if (!value || value === "NA") return 0;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value);
  if (!match) return 0;
  return Math.min(10080, (Number(match[1] ?? 0) * 1440) + (Number(match[2] ?? 0) * 60) + Number(match[3] ?? 0) + (Number(match[4] ?? 0) >= 30 ? 1 : 0));
}

export type ImportedRecipe = {
  sourceId: string; sourceAuthorId: string | null; sourceAuthorName: string;
  title: string; description: string; ingredients: { name: string; quantity: string; unit: string }[];
  instructions: string[]; prepMinutes: number; cookMinutes: number; servings: number;
  difficulty: "easy" | "medium" | "hard"; tags: string[]; imageUrl: string | null;
  publishedAt: string | null; rating: number | null; reviewCount: number | null; recipeYield: string | null;
  sourceData: Record<string, string | null>;
};

/** Maps a named source row into API-compatible recipe columns and retains every original field in sourceData. */
export function mapRecipeRow(headers: string[], cells: string[]): ImportedRecipe | null {
  const sourceData = Object.fromEntries(headers.map((key, i) => [key, scalar(cells[i])]));
  const id = sourceData.RecipeId;
  const title = sourceData.Name?.trim();
  if (!id || !/^\d+$/.test(id) || !title) return null;
  const vector = (field: string) => {
    try { return parseRVector(sourceData[field] ?? ""); }
    catch { throw new Error(`Malformed R vector in ${field} for source recipe ${id}.`); }
  };
  const parts = vector("RecipeIngredientParts").filter((v): v is string => !!v?.trim());
  const quantities = vector("RecipeIngredientQuantities");
  const ingredients = parts.slice(0, 100).map((name, i) => ({ name: name.trim().slice(0, 120), quantity: (quantities[i] ?? "to taste")?.trim().slice(0, 40) || "to taste", unit: "" }));
  if (!ingredients.length) ingredients.push({ name: "See original recipe", quantity: "1", unit: "" });
  const instructions = vector("RecipeInstructions").filter((v): v is string => !!v?.trim()).slice(0, 100).map(v => v.trim().slice(0, 2000));
  if (!instructions.length) instructions.push("See original recipe details.");
  const keywords = vector("Keywords").filter((v): v is string => !!v?.trim());
  const category = scalar(sourceData.RecipeCategory);
  const tags = [...new Set([category, ...keywords].filter((v): v is string => !!v).map(v => v.trim().toLowerCase().slice(0, 40)))].slice(0, 10);
  const images = vector("Images");
  const candidate = images.find((v): v is string => !!v && /^https:\/\//i.test(v));
  let imageUrl: string | null = null;
  if (candidate && candidate.length <= 2048) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password) imageUrl = candidate;
    } catch { /* Invalid source URLs are retained in sourceData and omitted from the display image field. */ }
  }
  const parsedServings = numberValue(sourceData.RecipeServings);
  return {
    sourceId: id, sourceAuthorId: scalar(sourceData.AuthorId), sourceAuthorName: (scalar(sourceData.AuthorName) ?? "Food.com contributor").slice(0, 80),
    title: title.slice(0, 160), description: (scalar(sourceData.Description) ?? "").slice(0, 2000), ingredients, instructions,
    prepMinutes: durationMinutes(sourceData.PrepTime), cookMinutes: durationMinutes(sourceData.CookTime),
    servings: parsedServings && parsedServings >= 1 ? Math.min(100, Math.trunc(parsedServings)) : 4,
    difficulty: keywords.some(v => /easy/i.test(v)) ? "easy" : keywords.some(v => /hard|advanced/i.test(v)) ? "hard" : "medium",
    tags, imageUrl,
    publishedAt: scalar(sourceData.DatePublished), rating: numberValue(sourceData.AggregatedRating),
    reviewCount: numberValue(sourceData.ReviewCount), recipeYield: scalar(sourceData.RecipeYield), sourceData
  };
}
