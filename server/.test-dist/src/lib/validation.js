"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.object = object;
exports.uuid = uuid;
exports.recipeId = recipeId;
exports.credentials = credentials;
exports.commentInput = commentInput;
exports.recipeInput = recipeInput;
exports.listParams = listParams;
/**
 * @module validation
 * Runtime validation of untrusted request values before they reach authentication or SQL.
 */
const errors_1 = require("./errors");
/**
 * Ensures later field checks cannot accidentally accept JSON arrays or null.
 * @param value - Parsed but untrusted JSON value.
 * @returns The original object with a narrowed type; does not mutate it.
 * @throws {ApiError} 400 when the value is not an object.
 */
function object(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        (0, errors_1.invalid)("Body must be a JSON object.");
    return value;
}
/**
 * Rejects typos and fields such as authorId that clients must not control.
 * @param value - Object being validated.
 * @param allowed - Explicit API field allowlist.
 * @returns Nothing; input is not mutated.
 * @throws {ApiError} 400 for the first unknown key.
 */
function fields(value, allowed) {
    const extra = Object.keys(value).find(key => !allowed.includes(key));
    if (extra)
        (0, errors_1.invalid)(`Unknown field: ${extra}.`);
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
function text(value, name, min, max) {
    if (typeof value !== "string")
        (0, errors_1.invalid)(`${name} must be a string.`);
    const result = value.trim();
    if (result.length < min || result.length > max)
        (0, errors_1.invalid)(`${name} must contain ${min}–${max} characters.`);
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
function integer(value, name, min, max) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
        (0, errors_1.invalid)(`${name} must be an integer from ${min} to ${max}.`);
    }
    return value;
}
/**
 * Rejects malformed IDs before PostgreSQL casts them, producing a useful client error.
 * @param value - ID from a route or query string.
 * @returns The original UUID-shaped string; does not check existence or UUID version.
 * @throws {ApiError} 400 for invalid syntax.
 */
function uuid(value) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
        (0, errors_1.invalid)("Invalid ID; expected a UUID.");
    return value;
}
/**
 * Accepts the numeric recipe IDs used in client URLs while retaining UUID support for older callers.
 * @param value - Recipe ID from a route segment.
 * @returns A validated numeric ID or UUID, unchanged.
 * @throws {ApiError} 400 for malformed or out-of-range IDs.
 */
function recipeId(value) {
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
        return value;
    if (/^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n)
        return value;
    (0, errors_1.invalid)("Invalid recipe ID; expected a positive integer or UUID.");
}
/**
 * Normalizes account lookup keys while preserving the user's exact password.
 * @param value - Untrusted registration/login body.
 * @param registration - Requires name and the stronger minimum password length when true.
 * @returns Validated credentials; does not hash passwords or write to storage.
 * @throws {ApiError} 400 for unknown fields or invalid credentials.
 */
function credentials(value, registration = false) {
    const input = object(value);
    fields(input, registration ? ["name", "username", "email", "password"] : ["email", "password"]);
    const email = text(input.email, "email", 3, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        (0, errors_1.invalid)("Enter a valid email address.");
    if (typeof input.password !== "string" || input.password.length < (registration ? 12 : 1) || input.password.length > 128) {
        (0, errors_1.invalid)(`password must contain ${registration ? 12 : 1}–128 characters.`);
    }
    if (registration && input.name !== undefined && input.username !== undefined && input.name !== input.username) {
        (0, errors_1.invalid)("Provide the same value for name and username, or provide only one.");
    }
    const name = registration ? text(input.username ?? input.name, "username", 1, 80) : undefined;
    return { email, password: input.password, name };
}
// comments only have a body, anything else in the json is rejected:
function commentInput(value) {
    const input = object(value);
    fields(input, ["body"]);
    return text(input.body, "body", 1, 1000);
}
/**
 * Shares recipe rules between creation and PATCH while preserving absent fields in patches.
 * @param value - Untrusted recipe object.
 * @param partial - Whether only supplied fields should be returned.
 * @returns A new normalized full recipe or patch; input remains unchanged.
 * @throws {ApiError} 400 for invalid fields, ranges, URLs, or empty patches.
 */
function recipeInput(value, partial = false) {
    const input = object(value);
    fields(input, ["title", "description", "ingredients", "instructions", "prepMinutes", "cookMinutes", "servings", "difficulty", "tags", "imageUrl"]);
    if (partial && Object.keys(input).length === 0)
        (0, errors_1.invalid)("Provide at least one field to update.");
    const out = {};
    if (!partial || "title" in input)
        out.title = text(input.title, "title", 1, 160);
    // FIXME: null description becomes empty on creation but is rejected in PATCH; make that contract consistent.
    if (!partial || "description" in input)
        out.description = text(input.description ?? (!partial ? "" : undefined), "description", 0, 2000);
    if (!partial || "ingredients" in input) {
        if (!Array.isArray(input.ingredients) || input.ingredients.length < 1 || input.ingredients.length > 100)
            (0, errors_1.invalid)("ingredients must contain 1–100 items.");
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
        if (!Array.isArray(input.instructions) || input.instructions.length < 1 || input.instructions.length > 100)
            (0, errors_1.invalid)("instructions must contain 1–100 steps.");
        out.instructions = input.instructions.map((step, index) => text(step, `instructions[${index}]`, 1, 2000));
    }
    if (!partial || "prepMinutes" in input)
        out.prepMinutes = integer(input.prepMinutes, "prepMinutes", 0, 10080);
    if (!partial || "cookMinutes" in input)
        out.cookMinutes = integer(input.cookMinutes, "cookMinutes", 0, 10080);
    if (!partial || "servings" in input)
        out.servings = integer(input.servings, "servings", 1, 100);
    if (!partial || "difficulty" in input) {
        if (!["easy", "medium", "hard"].includes(input.difficulty))
            (0, errors_1.invalid)("difficulty must be easy, medium, or hard.");
        out.difficulty = input.difficulty;
    }
    if (!partial || "tags" in input) {
        const tags = input.tags === undefined ? [] : input.tags;
        if (!Array.isArray(tags) || tags.length > 10)
            (0, errors_1.invalid)("tags must be an array of at most 10 strings.");
        out.tags = [...new Set(tags.map(tag => text(tag, "tag", 1, 40).toLowerCase()))];
    }
    // URLs are stored only; validation does not fetch images or confirm they exist.
    if (!partial || "imageUrl" in input) {
        out.imageUrl = null;
        if (input.imageUrl !== null && input.imageUrl !== undefined) {
            const url = text(input.imageUrl, "imageUrl", 1, 2048);
            let parsed;
            try {
                parsed = new URL(url);
            }
            catch {
                (0, errors_1.invalid)("imageUrl must be a valid HTTPS URL.");
            }
            if (parsed.protocol !== "https:" || parsed.username || parsed.password)
                (0, errors_1.invalid)("imageUrl must be an HTTPS URL without credentials.");
            out.imageUrl = url;
        }
    }
    return out;
}
/**
 * Gives all recipe lists the same bounded filter contract and rejects ambiguous duplicate keys.
 * @param url - Absolute request URL.
 * @returns Normalized filters with pagination defaults; no external side effects.
 * @throws {ApiError} 400 for invalid query values; TypeError for a malformed absolute URL.
 */
function listParams(url) {
    const params = new URL(url).searchParams;
    const allowed = ["page", "limit", "q", "tag", "difficulty", "maxTime", "authorId", "sort"];
    for (const key of params.keys()) {
        if (!allowed.includes(key) || params.getAll(key).length > 1)
            (0, errors_1.invalid)(`Unknown or repeated query parameter: ${key}.`);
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
    function numberParam(key, fallback, min, max) {
        const value = params.get(key);
        if (value !== null && !/^\d+$/.test(value))
            (0, errors_1.invalid)(`${key} must be an integer.`);
        return integer(value === null ? fallback : Number(value), key, min, max);
    }
    const difficulty = params.get("difficulty");
    const sort = params.get("sort") ?? "newest";
    if (sort !== "newest" && sort !== "quickest")
        (0, errors_1.invalid)("Invalid sort order.");
    if (difficulty !== null && !["easy", "medium", "hard"].includes(difficulty))
        (0, errors_1.invalid)("Invalid difficulty filter.");
    return {
        page: numberParam("page", 1, 1, 100000),
        limit: numberParam("limit", 20, 1, 100),
        q: params.has("q") ? text(params.get("q"), "q", 1, 200) : undefined,
        tag: params.has("tag") ? text(params.get("tag"), "tag", 1, 40).toLowerCase() : undefined,
        difficulty,
        sort,
        maxTime: params.has("maxTime") ? numberParam("maxTime", 0, 0, 20160) : undefined,
        authorId: params.has("authorId") ? uuid(params.get("authorId")) : undefined
    };
}
