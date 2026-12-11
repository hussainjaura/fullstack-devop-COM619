/**
 * @module validation
 * Runtime validation of untrusted request values before they reach authentication or SQL.
 */
import { invalid } from "./errors";

/**
 * Ensures later field checks cannot accidentally accept JSON arrays or null.
 * @param value - Parsed but untrusted JSON value.
 * @returns The original object with a narrowed type; does not mutate it.
 * @throws {ApiError} 400 when the value is not an object.
 */
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid("Body must be a JSON object.");
  return value as Record<string, unknown>;
}

/**
 * Rejects typos and fields such as authorId that clients must not control.
 * @param value - Object being validated.
 * @param allowed - Explicit API field allowlist.
 * @returns Nothing; input is not mutated.
 * @throws {ApiError} 400 for the first unknown key.
 */
function fields(value: Record<string, unknown>, allowed: string[]): void {
  const extra = Object.keys(value).find(key => !allowed.includes(key));
  if (extra) invalid(`Unknown field: ${extra}.`);
}

/**
 * Applies display-text bounds after trimming; passwords deliberately bypass this helper.
 * @param value - Untrusted field value.
 * @param name - Field name for client-facing errors.
 * @param min - Inclusive minimum trimmed length.
 * @param max - Inclusive maximum trimmed length.
 * @returns A trimmed string without mutating input.
 * @throws {ApiError} 400 for a wrong type or out-of-range length.
 */
function text(value: unknown, name: string, min: number, max: number): string {
  if (typeof value !== "string") invalid(`${name} must be a string.`);
  const result = value.trim();
  if (result.length < min || result.length > max) invalid(`${name} must contain ${min}–${max} characters.`);
  return result;
}

/**
 * Rejects coercion so strings, fractions, and non-finite numbers cannot bypass numeric rules.
 * @param value - Untrusted numeric field.
 * @param name - Field name for error messages.
 * @param min - Inclusive lower bound.
 * @param max - Inclusive upper bound.
 * @returns The accepted integer; no side effects.
 * @throws {ApiError} 400 for invalid type, precision, or range.
 */
function integer(value: unknown, name: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    invalid(`${name} must be an integer from ${min} to ${max}.`);
  }
  return value;
}

/**
 * Rejects malformed IDs before PostgreSQL casts them, producing a useful client error.
 * @param value - ID from a route or query string.
 * @returns The original UUID-shaped string; does not check existence or UUID version.
 * @throws {ApiError} 400 for invalid syntax.
 */
export function uuid(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) invalid("Invalid ID; expected a UUID.");
  return value;
}

/**
 * Accepts the numeric recipe IDs used in client URLs while retaining UUID support for older callers.
 * @param value - Recipe ID from a route segment.
 * @returns A validated numeric ID or UUID, unchanged.
 * @throws {ApiError} 400 for malformed or out-of-range IDs.
 */
export function recipeId(value: string): string {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return value;
  if (/^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n) return value;
  invalid("Invalid recipe ID; expected a positive integer or UUID.");
}

/**
 * Normalizes account lookup keys while preserving the user's exact password.
 * @param value - Untrusted registration/login body.
 * @param registration - Requires name and the stronger minimum password length when true.
 * @returns Validated credentials; does not hash passwords or write to storage.
 * @throws {ApiError} 400 for unknown fields or invalid credentials.
 */
export function credentials(value: unknown, registration = false) {
  const input = object(value);
  fields(input, registration ? ["name", "username", "email", "password"] : ["email", "password"]);
  const email = text(input.email, "email", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid("Enter a valid email address.");
  if (typeof input.password !== "string" || input.password.length < (registration ? 12 : 1) || input.password.length > 128) {
    invalid(`password must contain ${registration ? 12 : 1}–128 characters.`);
  }
  if (registration && input.name !== undefined && input.username !== undefined && input.name !== input.username) {
    invalid("Provide the same value for name and username, or provide only one.");
  }
  const name = registration ? text(input.username ?? input.name, "username", 1, 80) : undefined;
  return { email, password: input.password, name };
}

// comments only have a body, anything else in the json is rejected:
export function commentInput(value: unknown): string {
  const input = object(value);
  fields(input, ["body"]);
  return text(input.body, "body", 1, 1000);
}

// edit profile form, every field is optional so you can just change one thing:
export interface ProfileInput { name?: string; email?: string; bio?: string; currentPassword?: string }
export function profileInput(value: unknown): ProfileInput {
  const input = object(value);
  fields(input, ["name", "email", "bio", "currentPassword"]);
  const out: ProfileInput = {};
  if (input.name !== undefined) out.name = text(input.name, "name", 1, 80);
  if (input.email !== undefined) {
    out.email = text(input.email, "email", 3, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) invalid("Enter a valid email address.");
  }
  // bio can be empty, that just clears it:
  if (input.bio !== undefined) out.bio = text(input.bio, "bio", 0, 500);
  // password isnt trimmed same as login:
  if (input.currentPassword !== undefined) {
    if (typeof input.currentPassword !== "string" || input.currentPassword.length > 128) invalid("currentPassword must be a string.");
    out.currentPassword = input.currentPassword;
  }
  if (!Object.keys(out).some(key => key !== "currentPassword")) invalid("Send at least one of name, email or bio.");
  return out;
}

// Quantities remain strings to support fractions and cooking terms such as "to taste".
export interface Ingredient { name: string; quantity: string; unit: string }
export interface RecipeInput {
  title: string;
  description: string;
  ingredients: Ingredient[];
  instructions: string[];
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  imageUrl: string | null;
  visibility: "public" | "private";
}

/**
 * Validates PATCH input without adding defaults that would overwrite omitted fields.
 * @param value - Untrusted recipe patch.
 * @param partial - True to validate only supplied fields.
 * @returns A nonempty validated subset; does not mutate input.
 * @throws {ApiError} 400 for invalid fields or an empty patch.
 */
export function recipeInput(value: unknown, partial: true): Partial<RecipeInput>;
/**
 * Validates creation input and supplies defaults for optional recipe fields.
 * @param value - Untrusted recipe body.
 * @param partial - False or omitted for complete creation validation.
 * @returns All fields required by recipe persistence; does not write to storage.
 * @throws {ApiError} 400 when input fails recipe rules.
 */
export function recipeInput(value: unknown, partial?: false): RecipeInput;
/**
 * Shares recipe rules between creation and PATCH while preserving absent fields in patches.
 * @param value - Untrusted recipe object.
 * @param partial - Whether only supplied fields should be returned.
 * @returns A new normalized full recipe or patch; input remains unchanged.
 * @throws {ApiError} 400 for invalid fields, ranges, URLs, or empty patches.
 */
export function recipeInput(value: unknown, partial = false): Partial<RecipeInput> {
  const input = object(value);
  fields(input, ["title", "description", "ingredients", "instructions", "prepMinutes", "cookMinutes", "servings", "difficulty", "tags", "imageUrl", "visibility"]);
  if (partial && Object.keys(input).length === 0) invalid("Provide at least one field to update.");
  const out: Partial<RecipeInput> = {};
  if (!partial || "title" in input) out.title = text(input.title, "title", 1, 160);
  // FIXME: null description becomes empty on creation but is rejected in PATCH; make that contract consistent.
  if (!partial || "description" in input) out.description = text(input.description ?? (!partial ? "" : undefined), "description", 0, 2000);
  if (!partial || "ingredients" in input) {
    if (!Array.isArray(input.ingredients) || input.ingredients.length < 1 || input.ingredients.length > 100) invalid("ingredients must contain 1–100 items.");
    /**
     * Validates each nested ingredient so top-level checks cannot be bypassed inside arrays.
     * @param value - Untrusted ingredient object.
     * @param index - Position used in field-specific error messages.
     * @returns A new normalized ingredient; throws ApiError for invalid fields.
     */
    out.ingredients = input.ingredients.map((value, index) => {
      const item = object(value);
      fields(item, ["name", "quantity", "unit"]);
      return {
        name: text(item.name, `ingredients[${index}].name`, 1, 120),
        quantity: text(item.quantity, `ingredients[${index}].quantity`, 1, 40),
        unit: text(item.unit ?? "", `ingredients[${index}].unit`, 0, 40)
      };
    });
  }
  if (!partial || "instructions" in input) {
    if (!Array.isArray(input.instructions) || input.instructions.length < 1 || input.instructions.length > 100) invalid("instructions must contain 1–100 steps.");
    out.instructions = input.instructions.map((step, index) => text(step, `instructions[${index}]`, 1, 2000));
  }
  if (!partial || "prepMinutes" in input) out.prepMinutes = integer(input.prepMinutes, "prepMinutes", 0, 10080);
  if (!partial || "cookMinutes" in input) out.cookMinutes = integer(input.cookMinutes, "cookMinutes", 0, 10080);
  if (!partial || "servings" in input) out.servings = integer(input.servings, "servings", 1, 100);
  if (!partial || "difficulty" in input) {
    if (!["easy", "medium", "hard"].includes(input.difficulty as string)) invalid("difficulty must be easy, medium, or hard.");
    out.difficulty = input.difficulty as RecipeInput["difficulty"];
  }
  if (!partial || "tags" in input) {
    const tags = input.tags === undefined ? [] : input.tags;
    if (!Array.isArray(tags) || tags.length > 10) invalid("tags must be an array of at most 10 strings.");
    out.tags = [...new Set(tags.map(tag => text(tag, "tag", 1, 40).toLowerCase()))];
  }
  // URLs are stored only; validation does not fetch images or confirm they exist.
  if (!partial || "imageUrl" in input) {
    out.imageUrl = null;
    // photos from the create page come as a small base64 data url because there's no file storage:
    if (typeof input.imageUrl === "string" && input.imageUrl.startsWith("data:")) {
      if (input.imageUrl.length > 60000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(input.imageUrl)) invalid("imageUrl photo must be a small jpeg, png or webp.");
      out.imageUrl = input.imageUrl;
    } else if (input.imageUrl !== null && input.imageUrl !== undefined) {
      const url = text(input.imageUrl, "imageUrl", 1, 2048);
      let parsed: URL;
      try { parsed = new URL(url); } catch { invalid("imageUrl must be a valid HTTPS URL."); }
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) invalid("imageUrl must be an HTTPS URL without credentials.");
      out.imageUrl = url;
    }
  }
    // new recipes default to public; patches leave visibility alone unless supplied:
    if (!partial || "visibility" in input) {
      const visibility = input.visibility === undefined && !partial
        ? "public"
        : input.visibility;

      if (visibility !== "public" && visibility !== "private") {
        invalid("visibility must be public or private.");
      }

      out.visibility = visibility;
    }
  return out;
}

/**
 * Gives all recipe lists the same bounded filter contract and rejects ambiguous duplicate keys.
 * @param url - Absolute request URL.
 * @returns Normalized filters with pagination defaults; no external side effects.
 * @throws {ApiError} 400 for invalid query values; TypeError for a malformed absolute URL.
 */
export function listParams(url: string) {
  const params = new URL(url).searchParams;
  const allowed = ["page", "limit", "q", "tag", "difficulty", "maxTime", "authorId", "sort"];
  for (const key of params.keys()) {
    if (!allowed.includes(key) || params.getAll(key).length > 1) invalid(`Unknown or repeated query parameter: ${key}.`);
  }
  /**
   * Rejects empty values and exponent notation before converting query strings to numbers.
   * @param key - Query parameter name.
   * @param fallback - Value used only when the key is absent.
   * @param min - Inclusive lower bound.
   * @param max - Inclusive upper bound.
   * @returns A validated integer; does not mutate query parameters.
   * @throws {ApiError} 400 for invalid syntax or range.
   */
  function numberParam(key: string, fallback: number, min: number, max: number) {
    const value = params.get(key);
    if (value !== null && !/^\d+$/.test(value)) invalid(`${key} must be an integer.`);
    return integer(value === null ? fallback : Number(value), key, min, max);
  }
  const difficulty = params.get("difficulty");
  const sort = params.get("sort") ?? "newest";
  if (sort !== "newest" && sort !== "quickest") invalid("Invalid sort order.");
  if (difficulty !== null && !["easy", "medium", "hard"].includes(difficulty)) invalid("Invalid difficulty filter.");
  return {
    page: numberParam("page", 1, 1, 100000),
    limit: numberParam("limit", 20, 1, 100),
    q: params.has("q") ? text(params.get("q"), "q", 1, 200) : undefined,
    tag: params.has("tag") ? text(params.get("tag"), "tag", 1, 40).toLowerCase() : undefined,
    difficulty,
    sort,
    maxTime: params.has("maxTime") ? numberParam("maxTime", 0, 0, 20160) : undefined,
    authorId: params.has("authorId") ? uuid(params.get("authorId")!) : undefined
  };
}
