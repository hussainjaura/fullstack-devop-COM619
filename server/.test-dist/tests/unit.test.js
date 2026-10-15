"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * @module unit-tests
 * Exercises pure backend helpers with Node's test runner; no running API or PostgreSQL is needed.
 * Assertion failures fail the test run; the origin test temporarily changes and restores APP_URL.
 */
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const validation_1 = require("../src/lib/validation");
const password_1 = require("../src/lib/password");
const http_1 = require("../src/lib/http");
const errors_1 = require("../src/lib/errors");
const recipe_import_1 = require("../src/lib/recipe-import");
const node_stream_1 = require("node:stream");
// Whitespace and duplicate tag casing intentionally exercise normalization rather than ideal input only.
const recipe = {
    title: " Tomato pasta ", ingredients: [{ name: "Tomato", quantity: "2", unit: "" }],
    instructions: ["Chop tomatoes.", "Cook and serve."], prepMinutes: 5, cookMinutes: 15,
    servings: 2, difficulty: "easy", tags: ["Vegetarian", "vegetarian"]
};
(0, node_test_1.default)("dataset CSV reader preserves quoted commas, doubled quotes, and embedded newlines", async () => {
    const records = [];
    for await (const row of (0, recipe_import_1.csvRecords)(node_stream_1.Readable.from(['Name,Text\r\n"Berry, blue","line one\nline ""two"""\r\n'])))
        records.push(row);
    strict_1.default.deepEqual(records, [["Name", "Text"], ["Berry, blue", 'line one\nline "two"']]);
});
(0, node_test_1.default)("dataset R vectors and source rows normalize while retaining the original fields", () => {
    strict_1.default.deepEqual((0, recipe_import_1.parseRVector)('c("2", NA, "a\\nstep")'), ["2", null, "a\nstep"]);
    const row = (0, recipe_import_1.mapRecipeRow)(["RecipeId", "Name", "AuthorId", "AuthorName", "PrepTime", "CookTime", "RecipeServings", "RecipeIngredientParts", "RecipeIngredientQuantities", "RecipeInstructions", "Keywords", "Images", "Calories"], ["38", " Berry dessert ", "14", "Dancer", "PT45M", "PT24H", "4", 'c("berries", "sugar")', 'c("2 cups", NA)', 'c("Mix berries", "Freeze")', 'c("Easy", "Dessert")', 'c("https://example.com/a.jpg")', "120"]);
    strict_1.default.equal(row?.sourceId, "38");
    strict_1.default.equal(row?.title, "Berry dessert");
    strict_1.default.equal(row?.ingredients[1].quantity, "to taste");
    strict_1.default.equal(row?.prepMinutes, 45);
    strict_1.default.equal(row?.cookMinutes, 1440);
    strict_1.default.equal(row?.sourceData.Calories, "120");
    strict_1.default.equal(row?.sourceAuthorName, "Dancer");
});
/** Verifies account identifiers normalize without changing password meaning; returns void or throws an assertion. */
(0, node_test_1.default)("registration normalizes email, preserves password, and rejects weak/unknown fields", () => {
    const value = (0, validation_1.credentials)({ name: " Ada ", email: " ADA@example.com ", password: " passphrase 123 " }, true);
    strict_1.default.equal(value.email, "ada@example.com");
    strict_1.default.equal(value.name, "Ada");
    strict_1.default.equal(value.password, " passphrase 123 ");
    strict_1.default.equal((0, validation_1.credentials)({ username: " Amira ", email: "amira@example.com", password: "long-enough-passphrase" }, true).name, "Amira");
    strict_1.default.throws(() => (0, validation_1.credentials)({ name: "Ada", username: "Other", email: "ada@example.com", password: "long-enough-passphrase" }, true), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.credentials)({ name: "Ada", email: "a@example.com", password: "short" }, true), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.credentials)({ email: "bad", password: "abc" }), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.credentials)({ email: "a@example.com", password: "abc", role: "admin" }), errors_1.ApiError);
});
(0, node_test_1.default)("credential validation covers missing fields, types, and length boundaries", () => {
    for (const value of [null, [], {}, { email: "a@b.com" }, { email: "a@b.com", password: 1 },
        { email: "a@b.com", password: "x", extra: true }, { email: "x".repeat(255) + "@example.com", password: "x" }]) {
        strict_1.default.throws(() => (0, validation_1.credentials)(value), errors_1.ApiError);
    }
    strict_1.default.throws(() => (0, validation_1.credentials)({ name: "", email: "a@example.com", password: "x".repeat(12) }, true), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.credentials)({ name: "n".repeat(81), email: "a@example.com", password: "x".repeat(12) }, true), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.credentials)({ name: "Ada", email: "a@example.com", password: "x".repeat(129) }, true), errors_1.ApiError);
    strict_1.default.equal((0, validation_1.credentials)({ name: "n".repeat(80), email: "a@example.com", password: "x".repeat(128) }, true).name?.length, 80);
});
/** Verifies creation defaults and tag deduplication; returns void or throws an assertion. */
(0, node_test_1.default)("recipe validation applies defaults and normalizes tags", () => {
    const result = (0, validation_1.recipeInput)(recipe);
    strict_1.default.equal(result.title, "Tomato pasta");
    strict_1.default.deepEqual(result.tags, ["vegetarian"]);
    strict_1.default.equal(result.description, "");
    strict_1.default.equal(result.imageUrl, null);
});
(0, node_test_1.default)("recipe creation requires core fields and accepts documented boundaries", () => {
    const base = { title: "x", ingredients: [{ name: "x", quantity: "x" }], instructions: ["x"], prepMinutes: 0, cookMinutes: 10080, servings: 100, difficulty: "hard" };
    strict_1.default.equal((0, validation_1.recipeInput)(base).servings, 100);
    strict_1.default.equal((0, validation_1.recipeInput)({ ...base, title: "t".repeat(160), description: "d".repeat(2000) }).title.length, 160);
    for (const key of ["title", "ingredients", "instructions", "prepMinutes", "cookMinutes", "servings", "difficulty"]) {
        const incomplete = { ...base };
        delete incomplete[key];
        strict_1.default.throws(() => (0, validation_1.recipeInput)(incomplete), errors_1.ApiError, `missing ${key}`);
    }
    strict_1.default.throws(() => (0, validation_1.recipeInput)({ ...base, title: "t".repeat(161) }), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.recipeInput)({ ...base, description: "d".repeat(2001) }), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.recipeInput)({ ...base, ingredients: Array(101).fill({ name: "x", quantity: "x" }) }), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.recipeInput)({ ...base, instructions: Array(101).fill("x") }), errors_1.ApiError);
    strict_1.default.throws(() => (0, validation_1.recipeInput)({ ...base, tags: Array(11).fill("x") }), errors_1.ApiError);
    strict_1.default.equal((0, validation_1.recipeInput)({ ...base, tags: ["a".repeat(40)] }).tags[0]?.length, 40);
});
/** Guards against PATCH clearing absent fields or transferring ownership; returns void or throws an assertion. */
(0, node_test_1.default)("partial updates preserve absent fields and reject ownership changes", () => {
    strict_1.default.deepEqual((0, validation_1.recipeInput)({ title: "New title" }, true), { title: "New title" });
    strict_1.default.deepEqual((0, validation_1.recipeInput)({ imageUrl: null }, true), { imageUrl: null });
    for (const invalid of [{}, { authorId: "someone" }, { servings: 1.5 }, { cookMinutes: -1 }, { ingredients: [] }, { instructions: [""] }, { tags: null }, { description: null }]) {
        strict_1.default.throws(() => (0, validation_1.recipeInput)(invalid, true), errors_1.ApiError);
    }
});
/** Covers nested invalid values and disallowed image schemes; returns void or throws an assertion. */
(0, node_test_1.default)("recipe validation rejects invalid types and unsafe image URLs", () => {
    for (const invalid of [null, [], { ...recipe, servings: "2" }, { ...recipe, difficulty: "expert" }, { ...recipe, ingredients: [{ name: "Salt", quantity: 2 }] }]) {
        strict_1.default.throws(() => (0, validation_1.recipeInput)(invalid), errors_1.ApiError);
    }
    for (const imageUrl of ["javascript:alert(1)", "http://example.com/a.png", "https://user:password@example.com/a.png", "/relative.png"]) {
        strict_1.default.throws(() => (0, validation_1.recipeInput)({ imageUrl }, true), errors_1.ApiError);
    }
    strict_1.default.equal((0, validation_1.recipeInput)({ imageUrl: "https://example.com/a.png" }, true).imageUrl, "https://example.com/a.png");
});
/** Checks ambiguous query forms and pagination bounds; returns void or throws an assertion. */
(0, node_test_1.default)("pagination and filters are bounded and reject repeated parameters", () => {
    strict_1.default.equal((0, validation_1.listParams)("http://localhost/api/recipes").limit, 20);
    strict_1.default.equal((0, validation_1.listParams)("http://localhost/api/recipes?tag=VEGAN&maxTime=0").tag, "vegan");
    strict_1.default.equal((0, validation_1.listParams)("http://localhost/api/recipes?maxTime=0").maxTime, 0);
    for (const query of ["page=0", "limit=101", "page=1e3", "limit=", "page=1&page=2", "sort=title", "difficulty=expert", "q=", "authorId=wrong"]) {
        strict_1.default.throws(() => (0, validation_1.listParams)(`http://localhost/api/recipes?${query}`), errors_1.ApiError);
    }
    strict_1.default.throws(() => (0, validation_1.uuid)("1 OR 1=1"), errors_1.ApiError);
});
(0, node_test_1.default)("query parsing accepts upper bounds and rejects out-of-range filters", () => {
    strict_1.default.equal((0, validation_1.listParams)("http://localhost/?page=100000&limit=100&maxTime=20160&q=" + "q".repeat(200)).page, 100000);
    strict_1.default.equal((0, validation_1.listParams)("http://localhost/?tag=" + "t".repeat(40)).tag?.length, 40);
    for (const query of ["page=100001", "limit=0", "maxTime=20161", "q=" + "q".repeat(201), "tag=" + "t".repeat(41)]) {
        strict_1.default.throws(() => (0, validation_1.listParams)(`http://localhost/?${query}`), errors_1.ApiError);
    }
});
/** Accepts numeric client IDs and legacy UUIDs while rejecting malformed or out-of-range identifiers. */
(0, node_test_1.default)("recipe route IDs accept numeric client IDs and UUIDs", () => {
    strict_1.default.equal((0, validation_1.recipeId)("42"), "42");
    strict_1.default.equal((0, validation_1.recipeId)("123e4567-e89b-12d3-a456-426614174000"), "123e4567-e89b-12d3-a456-426614174000");
    for (const id of ["0", "-1", "9223372036854775808", "1 OR 1=1"])
        strict_1.default.throws(() => (0, validation_1.recipeId)(id), errors_1.ApiError);
});
/** Uses real crypto to check salt uniqueness and verification; resolves without a value or rejects on failure. */
(0, node_test_1.default)("passwords use unique salts and reject incorrect passwords", async () => {
    const first = await (0, password_1.hashPassword)("correct horse battery staple");
    const second = await (0, password_1.hashPassword)("correct horse battery staple");
    strict_1.default.notEqual(first, second);
    strict_1.default.equal(await (0, password_1.verifyPassword)("correct horse battery staple", first), true);
    strict_1.default.equal(await (0, password_1.verifyPassword)("incorrect", first), false);
    strict_1.default.equal(await (0, password_1.verifyPassword)("anything", "corrupt"), false);
    strict_1.default.match((0, password_1.tokenHash)("session-token"), /^[a-f0-9]{64}$/);
    strict_1.default.notEqual((0, password_1.tokenHash)("session-token"), "session-token");
});
/** Exercises body consumption and byte limits without HTTP I/O; resolves without a value or rejects on failure. */
(0, node_test_1.default)("JSON parser rejects malformed, oversized and non-JSON bodies", async () => {
    /**
     * Creates a fresh body stream for each parser assertion because requests cannot be consumed twice.
     * @param body - Raw payload, including intentionally invalid JSON.
     * @param contentType - Media type to exercise.
     * @returns A new in-memory Request; sends no network traffic.
     */
    const request = (body, contentType = "application/json") => new Request("http://localhost", { method: "POST", body, headers: { "Content-Type": contentType } });
    strict_1.default.deepEqual(await (0, http_1.readJson)(request('{"ok":true}')), { ok: true });
    await strict_1.default.rejects((0, http_1.readJson)(request("{")), (error) => error.status === 400);
    await strict_1.default.rejects((0, http_1.readJson)(request("{}", "text/plain")), (error) => error.status === 415);
    await strict_1.default.rejects((0, http_1.readJson)(request("x".repeat(http_1.MAX_BODY_BYTES + 1))), (error) => error.status === 413);
});
(0, node_test_1.default)("JSON parser accepts a valid body exactly at the byte limit", async () => {
    const body = `"${"x".repeat(http_1.MAX_BODY_BYTES - 2)}"`;
    strict_1.default.equal(new TextEncoder().encode(body).byteLength, http_1.MAX_BODY_BYTES);
    const response = await (0, http_1.readJson)(new Request("http://localhost", { method: "POST", body, headers: { "Content-Type": "application/json" } }));
    strict_1.default.equal(response.length, http_1.MAX_BODY_BYTES - 2);
});
/** Tests origin checks with a temporary APP_URL; restores the environment and returns void or throws. */
(0, node_test_1.default)("cookie mutations reject foreign origins", () => {
    const old = process.env.APP_URL;
    process.env.APP_URL = "http://localhost:3000";
    try {
        strict_1.default.doesNotThrow(() => (0, http_1.assertSameOrigin)(new Request("http://localhost:3000", { method: "POST", headers: { Origin: "http://localhost:3000" } })));
        strict_1.default.throws(() => (0, http_1.assertSameOrigin)(new Request("http://localhost:3000", { method: "POST", headers: { Origin: "https://attacker.example" } })), errors_1.ApiError);
        strict_1.default.throws(() => (0, http_1.assertSameOrigin)(new Request("http://localhost:3000", { method: "POST", headers: { "Sec-Fetch-Site": "cross-site" } })), errors_1.ApiError);
        for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
            strict_1.default.throws(() => (0, http_1.assertSameOrigin)(new Request("http://localhost:3000", { method, headers: { Origin: "https://attacker.example" } })), errors_1.ApiError, method);
            strict_1.default.throws(() => (0, http_1.assertSameOrigin)(new Request("http://localhost:3000", { method })), errors_1.ApiError, `${method} without Origin`);
        }
    }
    finally {
        if (old === undefined)
            delete process.env.APP_URL;
        else
            process.env.APP_URL = old;
    }
});
(0, node_test_1.default)("validation rejects prototype-pollution keys and deeply nested unknown fields", () => {
    for (const body of [
        JSON.parse('{"__proto__":{"isAdmin":true},"name":"Ada","email":"ada@example.com","password":"long-enough-passphrase"}'),
        JSON.parse('{"constructor":{"prototype":{"isAdmin":true}},"name":"Ada","email":"ada@example.com","password":"long-enough-passphrase"}')
    ])
        strict_1.default.throws(() => (0, validation_1.credentials)(body, true), errors_1.ApiError);
    const nested = JSON.parse(`{"email":"deep@example.com","password":"x","extra":${"[".repeat(300)}0${"]".repeat(300)}}`);
    strict_1.default.throws(() => (0, validation_1.credentials)(nested), errors_1.ApiError);
});
(0, node_test_1.default)("endpoint adds request and no-store headers to successful responses", async () => {
    const handler = (0, http_1.endpoint)(async () => Response.json({ ok: true }));
    const response = await handler(new Request("http://localhost"), undefined);
    strict_1.default.equal(response.status, 200);
    strict_1.default.equal(response.headers.get("Cache-Control"), "no-store");
    strict_1.default.match(response.headers.get("X-Request-Id") ?? "", /^[0-9a-f-]{36}$/i);
});
/** Checks the shared error contract without a server; resolves without a value or rejects on assertion failure. */
(0, node_test_1.default)("API error responses contain status, code and request ID", async () => {
    /** Deliberately throws a client-safe rate-limit error; the wrapper must convert it into a 429 response. */
    const handler = (0, http_1.endpoint)(async () => { throw new errors_1.ApiError(429, "RATE_LIMITED", "Try later.", { "Retry-After": "60" }); });
    const response = await handler(new Request("http://localhost"), undefined);
    strict_1.default.equal(response.status, 429);
    strict_1.default.equal(response.headers.get("Retry-After"), "60");
    strict_1.default.equal(response.headers.get("Cache-Control"), "no-store");
    const body = await response.json();
    strict_1.default.equal(body.error.code, "RATE_LIMITED");
    strict_1.default.equal(body.error.requestId, response.headers.get("X-Request-Id"));
});
(0, node_test_1.default)("unexpected endpoint errors become generic 500 responses without internals", async () => {
    const handler = (0, http_1.endpoint)(async () => { throw new Error("private SQL password and stack detail"); });
    const response = await handler(new Request("http://localhost"), undefined);
    const body = await response.text();
    strict_1.default.equal(response.status, 500);
    strict_1.default.equal(response.headers.get("Cache-Control"), "no-store");
    strict_1.default.match(body, /INTERNAL_ERROR/);
    strict_1.default.match(body, /An unexpected error occurred\./);
    strict_1.default.doesNotMatch(body, /private SQL password|stack detail|at .*\.test\.js/);
});
