"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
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
const auth_1 = require("../src/lib/auth");
const db_1 = require("../src/lib/db");
const recipes_1 = require("../src/lib/recipes");
const pg_1 = require("pg");
/** Missing ingredient names must not shift the quantities of later source items. */
(0, node_test_1.default)("dataset ingredients retain their original quantity positions across missing names", () => {
    const row = (0, recipe_import_1.mapRecipeRow)(["RecipeId", "Name", "RecipeIngredientParts", "RecipeIngredientQuantities"], ["1", "Bread", 'c(NA, "flour", " ", "salt", "water")', 'c("wrong", "2 cups", "wrong", "1 tsp", NA)']);
    strict_1.default.deepEqual(row?.ingredients, [
        { name: "flour", quantity: "2 cups", unit: "" },
        { name: "salt", quantity: "1 tsp", unit: "" },
        { name: "water", quantity: "to taste", unit: "" }
    ]);
});
/** Exercises transaction cleanup without opening a PostgreSQL connection. */
(0, node_test_1.default)("transactions preserve the initiating error and discard a client when rollback fails", async (t) => {
    const shared = globalThis;
    const previous = shared.recipePool;
    const pool = new pg_1.Pool();
    shared.recipePool = pool;
    t.after(async () => { shared.recipePool = previous; await pool.end(); });
    const original = new Error("write failed");
    const rollback = new Error("connection lost during rollback");
    const calls = [];
    const released = [];
    let failRollback = true;
    const client = {
        async query(sql) {
            calls.push(sql);
            if (sql === "ROLLBACK" && failRollback)
                throw rollback;
            return { rows: [], rowCount: 0 };
        },
        release(destroy) { released.push(destroy); }
    };
    t.mock.method(pool, "connect", async () => client);
    await strict_1.default.rejects((0, db_1.transaction)(async () => { throw original; }), error => error === original);
    strict_1.default.deepEqual(calls, ["BEGIN", "ROLLBACK"]);
    strict_1.default.deepEqual(released, [true]);
    failRollback = false;
    calls.length = 0;
    released.length = 0;
    await strict_1.default.rejects((0, db_1.transaction)(async () => { throw original; }), error => error === original);
    strict_1.default.deepEqual(calls, ["BEGIN", "ROLLBACK"]);
    strict_1.default.equal(released.length, 1);
    strict_1.default.ok(!released[0], "a successful rollback permits connection reuse");
    calls.length = 0;
    released.length = 0;
    strict_1.default.equal(await (0, db_1.transaction)(async () => "saved"), "saved");
    strict_1.default.deepEqual(calls, ["BEGIN", "COMMIT"]);
    strict_1.default.equal(released.length, 1);
    strict_1.default.ok(!released[0]);
});
/** Registration must translate only the email constraint, preserving unrelated failures. */
(0, node_test_1.default)("registration distinguishes email conflicts from other unique constraints", async (t) => {
    const shared = globalThis;
    const previous = shared.recipePool;
    const oldSecret = process.env.RATE_LIMIT_SECRET;
    const pool = new pg_1.Pool();
    shared.recipePool = pool;
    process.env.RATE_LIMIT_SECRET = "unit-test-rate-limit-secret-not-for-production";
    t.after(async () => {
        shared.recipePool = previous;
        if (oldSecret === undefined)
            delete process.env.RATE_LIMIT_SECRET;
        else
            process.env.RATE_LIMIT_SECRET = oldSecret;
        await pool.end();
    });
    t.mock.method(pool, "query", async () => ({ rows: [{ attempts: 1, retryAfter: 900 }], rowCount: 1 }));
    let failure;
    const client = {
        async query(sql) {
            if (sql.startsWith("INSERT"))
                throw failure;
            return { rows: [], rowCount: 0 };
        },
        release() { }
    };
    t.mock.method(pool, "connect", async () => client);
    for (const constraint of ["users_email_key", "users_pkey", "sessions_pkey", undefined]) {
        await t.test(constraint ?? "unknown constraint", async () => {
            failure = Object.assign(new Error("unique violation"), { code: "23505", constraint });
            await strict_1.default.rejects((0, auth_1.register)({ name: "Reader", email: "reader@example.com", password: "long-enough-test-password" }, new Request("http://localhost")), error => constraint === "users_email_key"
                ? error instanceof errors_1.ApiError && error.status === 409 && error.code === "EMAIL_IN_USE"
                : error === failure);
        });
    }
});
/** Retry success must not depend on whether the recipe was addressed by numeric ID or UUID. */
(0, node_test_1.default)("removing a favorite succeeds after recipe deletion but preserves database failures", async (t) => {
    const shared = globalThis;
    const previous = shared.recipePool;
    const pool = new pg_1.Pool();
    shared.recipePool = pool;
    t.after(async () => { shared.recipePool = previous; await pool.end(); });
    const statements = [];
    const lookup = t.mock.method(pool, "query", async (sql, values) => {
        statements.push({ sql, values });
        return { rows: [], rowCount: 0 };
    });
    const userId = "11111111-1111-4111-8111-111111111111";
    for (const id of ["42", "22222222-2222-4222-8222-222222222222"]) {
        statements.length = 0;
        await strict_1.default.doesNotReject((0, recipes_1.unsaveRecipe)(id, userId));
        strict_1.default.equal(statements.length, 1);
        strict_1.default.match(statements[0].sql, /DELETE FROM favorites WHERE user_id = \$1/);
        if (id === "42") {
            strict_1.default.match(statements[0].sql, /AND recipe_id = \(SELECT id FROM recipes WHERE public_id = \$2\)/);
        }
        else {
            strict_1.default.match(statements[0].sql, /AND recipe_id = \$2$/);
        }
        strict_1.default.deepEqual(statements[0].values, [userId, id]);
    }
    const outage = new Error("database offline");
    lookup.mock.mockImplementation(async () => { throw outage; });
    await strict_1.default.rejects((0, recipes_1.unsaveRecipe)("42", userId), error => error === outage);
});
(0, node_test_1.default)("public recipe authentication accepts anonymous and malformed-cookie visitors", async () => {
    for (const cookie of ["", "recipe_session=invalid", "unrelated=value"]) {
        strict_1.default.equal(await (0, auth_1.optionalUser)(new Request("http://localhost/api/recipes", { headers: { Cookie: cookie } })), null);
    }
});
(0, node_test_1.default)("optional authentication preserves viewer identity, ignores expired sessions and propagates outages", async (t) => {
    const shared = globalThis;
    const previous = shared.recipePool;
    const pool = new pg_1.Pool();
    shared.recipePool = pool;
    t.after(async () => { shared.recipePool = previous; await pool.end(); });
    const user = { id: "11111111-1111-4111-8111-111111111111", name: "Reader", email: "reader@example.com", createdAt: new Date() };
    const request = new Request("http://localhost/api/recipes", { headers: { Cookie: `recipe_session=${"a".repeat(64)}` } });
    const lookup = t.mock.method(pool, "query", async () => ({ rows: [user] }));
    strict_1.default.deepEqual(await (0, auth_1.optionalUser)(request), { ...user, username: "Reader" });
    lookup.mock.mockImplementation(async () => ({ rows: [] }));
    strict_1.default.equal(await (0, auth_1.optionalUser)(request), null);
    const outage = new Error("Database unavailable");
    lookup.mock.mockImplementation(async () => { throw outage; });
    await strict_1.default.rejects((0, auth_1.optionalUser)(request), error => error === outage);
});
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
(0, node_test_1.default)("recipe sorting accepts only supported modes", () => {
    strict_1.default.equal((0, validation_1.listParams)("http://local/recipes").sort, "newest");
    strict_1.default.equal((0, validation_1.listParams)("http://local/recipes?sort=quickest").sort, "quickest");
    strict_1.default.equal((0, validation_1.listParams)("http://local/recipes?sort=newest").sort, "newest");
    for (const value of ["", "title", "quickest&sort=newest", "created_at%20DESC"]) {
        strict_1.default.throws(() => (0, validation_1.listParams)("http://local/recipes?sort=" + value), errors_1.ApiError);
    }
});
(0, node_test_1.default)("recipe list orders before pagination and binds combined filters", async (t) => {
    const { listRecipes } = await Promise.resolve().then(() => __importStar(require("../src/lib/recipes")));
    const shared = globalThis;
    const previous = shared.recipePool;
    const pool = new pg_1.Pool();
    shared.recipePool = pool;
    t.after(async () => { shared.recipePool = previous; await pool.end(); });
    const statements = [];
    t.mock.method(pool, "query", async (sql, values) => {
        statements.push({ sql, values });
        return { rows: [{ data: [], total: 0 }] };
    });
    await listRecipes("http://local/recipes?sort=quickest&q=curry&tag=vegetarian&maxTime=30&page=2&limit=10");
    strict_1.default.match(statements[0].sql, /ORDER BY r.prep_minutes \+ r.cook_minutes ASC, r.created_at DESC, r.id DESC\s+LIMIT/);
    strict_1.default.deepEqual(statements[0].values, ["curry", "vegetarian", 30, 10, 10, null]);
    await listRecipes("http://local/recipes");
    strict_1.default.match(statements[1].sql, /ORDER BY r.created_at DESC, r.id DESC\s+LIMIT/);
});
