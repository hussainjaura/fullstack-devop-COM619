/**
 * @module unit-tests
 * Exercises pure backend helpers with Node's test runner; no running API or PostgreSQL is needed.
 * Assertion failures fail the test run; the origin test temporarily changes and restores APP_URL.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { credentials, listParams, profileInput, recipeId, recipeInput, uuid } from "../src/lib/validation";
import { imageType, readAvatar, updateProfile } from "../src/lib/profile";
import { addComment, listComments } from "../src/lib/comments";
import sharp from "sharp";
import { GET as health } from "../src/app/api/health/route";
import { hashPassword, tokenHash, verifyPassword } from "../src/lib/password";
import { assertSameOrigin, endpoint, MAX_BODY_BYTES, readJson } from "../src/lib/http";
import { ApiError } from "../src/lib/errors";
import { csvRecords, mapRecipeRow, parseRVector } from "../src/lib/recipe-import";
import { Readable } from "node:stream";
import { optionalUser, register } from "../src/lib/auth";
import { transaction } from "../src/lib/db";
import { unsaveRecipe } from "../src/lib/recipes";
import { Pool } from "pg";

/** Missing ingredient names must not shift the quantities of later source items. */
test("dataset ingredients retain their original quantity positions across missing names", () => {
  const row = mapRecipeRow(
    ["RecipeId", "Name", "RecipeIngredientParts", "RecipeIngredientQuantities"],
    ["1", "Bread", 'c(NA, "flour", " ", "salt", "water")', 'c("wrong", "2 cups", "wrong", "1 tsp", NA)']
  );
  assert.deepEqual(row?.ingredients, [
    { name: "flour", quantity: "2 cups", unit: "" },
    { name: "salt", quantity: "1 tsp", unit: "" },
    { name: "water", quantity: "to taste", unit: "" }
  ]);
});

/** Exercises transaction cleanup without opening a PostgreSQL connection. */
test("transactions preserve the initiating error and discard a client when rollback fails", async t => {
  const shared = globalThis as typeof globalThis & { recipePool?: Pool };
  const previous = shared.recipePool;
  const pool = new Pool();
  shared.recipePool = pool;
  t.after(async () => { shared.recipePool = previous; await pool.end(); });
  const original = new Error("write failed");
  const rollback = new Error("connection lost during rollback");
  const calls: string[] = [];
  const released: (boolean | undefined)[] = [];
  let failRollback = true;
  const client = {
    async query(sql: string) {
      calls.push(sql);
      if (sql === "ROLLBACK" && failRollback) throw rollback;
      return { rows: [], rowCount: 0 };
    },
    release(destroy?: boolean) { released.push(destroy); }
  };
  t.mock.method(pool, "connect", async () => client);
  await assert.rejects(transaction(async () => { throw original; }), error => error === original);
  assert.deepEqual(calls, ["BEGIN", "ROLLBACK"]);
  assert.deepEqual(released, [true]);

  failRollback = false;
  calls.length = 0;
  released.length = 0;
  await assert.rejects(transaction(async () => { throw original; }), error => error === original);
  assert.deepEqual(calls, ["BEGIN", "ROLLBACK"]);
  assert.equal(released.length, 1);
  assert.ok(!released[0], "a successful rollback permits connection reuse");

  calls.length = 0;
  released.length = 0;
  assert.equal(await transaction(async () => "saved"), "saved");
  assert.deepEqual(calls, ["BEGIN", "COMMIT"]);
  assert.equal(released.length, 1);
  assert.ok(!released[0]);
});

/** Registration must translate only the email constraint, preserving unrelated failures. */
test("registration distinguishes email conflicts from other unique constraints", async t => {
  const shared = globalThis as typeof globalThis & { recipePool?: Pool };
  const previous = shared.recipePool;
  const oldSecret = process.env.RATE_LIMIT_SECRET;
  const pool = new Pool();
  shared.recipePool = pool;
  process.env.RATE_LIMIT_SECRET = "unit-test-rate-limit-secret-not-for-production";
  t.after(async () => {
    shared.recipePool = previous;
    if (oldSecret === undefined) delete process.env.RATE_LIMIT_SECRET;
    else process.env.RATE_LIMIT_SECRET = oldSecret;
    await pool.end();
  });
  t.mock.method(pool, "query", async () => ({ rows: [{ attempts: 1, retryAfter: 900 }], rowCount: 1 }));
  let failure: Error & { code: string; constraint?: string };
  const client = {
    async query(sql: string) {
      if (sql.startsWith("INSERT")) throw failure;
      return { rows: [], rowCount: 0 };
    },
    release() {}
  };
  t.mock.method(pool, "connect", async () => client);
  for (const constraint of ["users_email_key", "users_pkey", "sessions_pkey", undefined]) {
    await t.test(constraint ?? "unknown constraint", async () => {
      failure = Object.assign(new Error("unique violation"), { code: "23505", constraint });
      await assert.rejects(register({ name: "Reader", email: "reader@example.com", password: "long-enough-test-password" }, new Request("http://localhost")),
        error => constraint === "users_email_key"
          ? error instanceof ApiError && error.status === 409 && error.code === "EMAIL_IN_USE"
          : error === failure);
    });
  }
});

/** Retry success must not depend on whether the recipe was addressed by numeric ID or UUID. */
test("removing a favorite succeeds after recipe deletion but preserves database failures", async t => {
  const shared = globalThis as typeof globalThis & { recipePool?: Pool };
  const previous = shared.recipePool;
  const pool = new Pool();
  shared.recipePool = pool;
  t.after(async () => { shared.recipePool = previous; await pool.end(); });
  const statements: { sql: string; values: unknown[] }[] = [];
  const lookup = t.mock.method(pool, "query", async (sql: string, values: unknown[]) => {
    statements.push({ sql, values });
    return { rows: [], rowCount: 0 };
  });
  const userId = "11111111-1111-4111-8111-111111111111";
  for (const id of ["42", "22222222-2222-4222-8222-222222222222"]) {
    statements.length = 0;
    await assert.doesNotReject(unsaveRecipe(id, userId));
    assert.equal(statements.length, 1);
    assert.match(statements[0].sql, /DELETE FROM favorites WHERE user_id = \$1/);
    if (id === "42") {
      assert.match(statements[0].sql, /AND recipe_id = \(SELECT id FROM recipes WHERE public_id = \$2\)/);
    } else {
      assert.match(statements[0].sql, /AND recipe_id = \$2$/);
    }
    assert.deepEqual(statements[0].values, [userId, id]);
  }
  const outage = new Error("database offline");
  lookup.mock.mockImplementation(async () => { throw outage; });
  await assert.rejects(unsaveRecipe("42", userId), error => error === outage);
});

test("public recipe authentication accepts anonymous and malformed-cookie visitors", async () => {
  for (const cookie of ["", "recipe_session=invalid", "unrelated=value"]) {
    assert.equal(await optionalUser(new Request("http://localhost/api/recipes", { headers: { Cookie: cookie } })), null);
  }
});

test("optional authentication preserves viewer identity, ignores expired sessions and propagates outages", async t => {
  const shared = globalThis as typeof globalThis & { recipePool?: Pool };
  const previous = shared.recipePool;
  const pool = new Pool();
  shared.recipePool = pool;
  t.after(async () => { shared.recipePool = previous; await pool.end(); });
  const user = { id: "11111111-1111-4111-8111-111111111111", name: "Reader", email: "reader@example.com", createdAt: new Date() };
  const request = new Request("http://localhost/api/recipes", { headers: { Cookie: `recipe_session=${"a".repeat(64)}` } });
  const lookup = t.mock.method(pool, "query", async () => ({ rows: [user] }));
  assert.deepEqual(await optionalUser(request), { ...user, username: "Reader", avatarUrl: null });
  lookup.mock.mockImplementation(async () => ({ rows: [] }));
  assert.equal(await optionalUser(request), null);
  const outage = new Error("Database unavailable");
  lookup.mock.mockImplementation(async () => { throw outage; });
  await assert.rejects(optionalUser(request), error => error === outage);
});

// Whitespace and duplicate tag casing intentionally exercise normalization rather than ideal input only.
const recipe = {
  title: " Tomato pasta ", ingredients: [{ name: "Tomato", quantity: "2", unit: "" }],
  instructions: ["Chop tomatoes.", "Cook and serve."], prepMinutes: 5, cookMinutes: 15,
  servings: 2, difficulty: "easy", tags: ["Vegetarian", "vegetarian"]
};

test("dataset CSV reader preserves quoted commas, doubled quotes, and embedded newlines", async () => {
  const records = [];
  for await (const row of csvRecords(Readable.from(['Name,Text\r\n"Berry, blue","line one\nline ""two"""\r\n'])) ) records.push(row);
  assert.deepEqual(records, [["Name", "Text"], ["Berry, blue", 'line one\nline "two"']]);
});

test("dataset R vectors and source rows normalize while retaining the original fields", () => {
  assert.deepEqual(parseRVector('c("2", NA, "a\\nstep")'), ["2", null, "a\nstep"]);
  const row = mapRecipeRow(
    ["RecipeId", "Name", "AuthorId", "AuthorName", "PrepTime", "CookTime", "RecipeServings", "RecipeIngredientParts", "RecipeIngredientQuantities", "RecipeInstructions", "Keywords", "Images", "Calories"],
    ["38", " Berry dessert ", "14", "Dancer", "PT45M", "PT24H", "4", 'c("berries", "sugar")', 'c("2 cups", NA)', 'c("Mix berries", "Freeze")', 'c("Easy", "Dessert")', 'c("https://example.com/a.jpg")', "120"]
  );
  assert.equal(row?.sourceId, "38");
  assert.equal(row?.title, "Berry dessert");
  assert.equal(row?.ingredients[1].quantity, "to taste");
  assert.equal(row?.prepMinutes, 45);
  assert.equal(row?.cookMinutes, 1440);
  assert.equal(row?.sourceData.Calories, "120");
  assert.equal(row?.sourceAuthorName, "Dancer");
});

/** Verifies account identifiers normalize without changing password meaning; returns void or throws an assertion. */
test("registration normalizes email, preserves password, and rejects weak/unknown fields", () => {
  const value = credentials({ name: " Ada ", email: " ADA@example.com ", password: " passphrase 123 " }, true);
  assert.equal(value.email, "ada@example.com");
  assert.equal(value.name, "Ada");
  assert.equal(value.password, " passphrase 123 ");
  assert.equal(credentials({ username: " Amira ", email: "amira@example.com", password: "long-enough-passphrase" }, true).name, "Amira");
  assert.throws(() => credentials({ name: "Ada", username: "Other", email: "ada@example.com", password: "long-enough-passphrase" }, true), ApiError);
  assert.throws(() => credentials({ name: "Ada", email: "a@example.com", password: "short" }, true), ApiError);
  assert.throws(() => credentials({ email: "bad", password: "abc" }), ApiError);
  assert.throws(() => credentials({ email: "a@example.com", password: "abc", role: "admin" }), ApiError);
});

test("credential validation covers missing fields, types, and length boundaries", () => {
  for (const value of [null, [], {}, { email: "a@b.com" }, { email: "a@b.com", password: 1 },
    { email: "a@b.com", password: "x", extra: true }, { email: "x".repeat(255) + "@example.com", password: "x" }]) {
    assert.throws(() => credentials(value), ApiError);
  }
  assert.throws(() => credentials({ name: "", email: "a@example.com", password: "x".repeat(12) }, true), ApiError);
  assert.throws(() => credentials({ name: "n".repeat(81), email: "a@example.com", password: "x".repeat(12) }, true), ApiError);
  assert.throws(() => credentials({ name: "Ada", email: "a@example.com", password: "x".repeat(129) }, true), ApiError);
  assert.equal(credentials({ name: "n".repeat(80), email: "a@example.com", password: "x".repeat(128) }, true).name?.length, 80);
});

// profile form can send just one field, emails are lowercased and junk fields are rejected:
test("profile validation trims fields and rejects empty or unknown updates", () => {
  assert.deepEqual(profileInput({ name: " Hussain ", email: " ME@Example.com " }), { name: "Hussain", email: "me@example.com" });
  assert.equal(profileInput({ bio: "" }).bio, "");
  assert.throws(() => profileInput({}), ApiError);
  assert.throws(() => profileInput({ currentPassword: "only-this" }), ApiError);
  assert.throws(() => profileInput({ name: "Ada", role: "admin" }), ApiError);
  assert.throws(() => profileInput({ bio: "b".repeat(501) }), ApiError);
});

// the picture type comes from the bytes so renaming a file to .png doesnt get it through:
test("avatar uploads are recognised by their bytes", () => {
  assert.equal(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(imageType(new TextEncoder().encode("RIFF0000WEBPVP8 ")), "image/webp");
  assert.equal(imageType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
});

/** Verifies creation defaults and tag deduplication; returns void or throws an assertion. */
test("recipe validation applies defaults and normalizes tags", () => {
  const result = recipeInput(recipe);
  assert.equal(result.title, "Tomato pasta");
  assert.deepEqual(result.tags, ["vegetarian"]);
  assert.equal(result.description, "");
  assert.equal(result.imageUrl, null);
});

test("recipe creation requires core fields and accepts documented boundaries", () => {
  const base = { title: "x", ingredients: [{ name: "x", quantity: "x" }], instructions: ["x"], prepMinutes: 0, cookMinutes: 10080, servings: 100, difficulty: "hard" };
  assert.equal(recipeInput(base).servings, 100);
  assert.equal(recipeInput({ ...base, title: "t".repeat(160), description: "d".repeat(2000) }).title.length, 160);
  for (const key of ["title", "ingredients", "instructions", "prepMinutes", "cookMinutes", "servings", "difficulty"] as const) {
    const incomplete = { ...base };
    delete (incomplete as Record<string, unknown>)[key];
    assert.throws(() => recipeInput(incomplete), ApiError, `missing ${key}`);
  }
  assert.throws(() => recipeInput({ ...base, title: "t".repeat(161) }), ApiError);
  assert.throws(() => recipeInput({ ...base, description: "d".repeat(2001) }), ApiError);
  assert.throws(() => recipeInput({ ...base, ingredients: Array(101).fill({ name: "x", quantity: "x" }) }), ApiError);
  assert.throws(() => recipeInput({ ...base, instructions: Array(101).fill("x") }), ApiError);
  assert.throws(() => recipeInput({ ...base, tags: Array(11).fill("x") }), ApiError);
  assert.equal(recipeInput({ ...base, tags: ["a".repeat(40)] }).tags[0]?.length, 40);
});

/** Guards against PATCH clearing absent fields or transferring ownership; returns void or throws an assertion. */
test("partial updates preserve absent fields and reject ownership changes", () => {
  assert.deepEqual(recipeInput({ title: "New title" }, true), { title: "New title" });
  assert.deepEqual(recipeInput({ imageUrl: null }, true), { imageUrl: null });
  for (const invalid of [{}, { authorId: "someone" }, { servings: 1.5 }, { cookMinutes: -1 }, { ingredients: [] }, { instructions: [""] }, { tags: null }, { description: null }]) {
    assert.throws(() => recipeInput(invalid, true), ApiError);
  }
});

/** Covers nested invalid values and disallowed image schemes; returns void or throws an assertion. */
test("recipe validation rejects invalid types and unsafe image URLs", () => {
  for (const invalid of [null, [], { ...recipe, servings: "2" }, { ...recipe, difficulty: "expert" }, { ...recipe, ingredients: [{ name: "Salt", quantity: 2 }] }]) {
    assert.throws(() => recipeInput(invalid), ApiError);
  }
  for (const imageUrl of ["javascript:alert(1)", "http://example.com/a.png", "https://user:password@example.com/a.png", "/relative.png"]) {
    assert.throws(() => recipeInput({ imageUrl }, true), ApiError);
  }
  assert.equal(recipeInput({ imageUrl: "https://example.com/a.png" }, true).imageUrl, "https://example.com/a.png");
  // cover photos from the create page come as small data urls, only images though:
  assert.equal(recipeInput({ imageUrl: "data:image/jpeg;base64,AAAA" }, true).imageUrl, "data:image/jpeg;base64,AAAA");
  assert.throws(() => recipeInput({ imageUrl: "data:text/html;base64,AAAA" }, true), ApiError);
});

/** Checks ambiguous query forms and pagination bounds; returns void or throws an assertion. */
test("pagination and filters are bounded and reject repeated parameters", () => {
  assert.equal(listParams("http://localhost/api/recipes").limit, 20);
  assert.equal(listParams("http://localhost/api/recipes?tag=VEGAN&maxTime=0").tag, "vegan");
  assert.equal(listParams("http://localhost/api/recipes?maxTime=0").maxTime, 0);
  for (const query of ["page=0", "limit=101", "page=1e3", "limit=", "page=1&page=2", "sort=title", "difficulty=expert", "q=", "authorId=wrong"]) {
    assert.throws(() => listParams(`http://localhost/api/recipes?${query}`), ApiError);
  }
  assert.throws(() => uuid("1 OR 1=1"), ApiError);
});

test("query parsing accepts upper bounds and rejects out-of-range filters", () => {
  assert.equal(listParams("http://localhost/?page=100000&limit=100&maxTime=20160&q=" + "q".repeat(200)).page, 100000);
  assert.equal(listParams("http://localhost/?tag=" + "t".repeat(40)).tag?.length, 40);
  for (const query of ["page=100001", "limit=0", "maxTime=20161", "q=" + "q".repeat(201), "tag=" + "t".repeat(41)]) {
    assert.throws(() => listParams(`http://localhost/?${query}`), ApiError);
  }
});

/** Accepts numeric client IDs and legacy UUIDs while rejecting malformed or out-of-range identifiers. */
test("recipe route IDs accept numeric client IDs and UUIDs", () => {
  assert.equal(recipeId("42"), "42");
  assert.equal(recipeId("123e4567-e89b-12d3-a456-426614174000"), "123e4567-e89b-12d3-a456-426614174000");
  for (const id of ["0", "-1", "9223372036854775808", "1 OR 1=1"]) assert.throws(() => recipeId(id), ApiError);
});

/** Uses real crypto to check salt uniqueness and verification; resolves without a value or rejects on failure. */
test("passwords use unique salts and reject incorrect passwords", async () => {
  const first = await hashPassword("correct horse battery staple");
  const second = await hashPassword("correct horse battery staple");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("correct horse battery staple", first), true);
  assert.equal(await verifyPassword("incorrect", first), false);
  assert.equal(await verifyPassword("anything", "corrupt"), false);
  assert.match(tokenHash("session-token"), /^[a-f0-9]{64}$/);
  assert.notEqual(tokenHash("session-token"), "session-token");
});

/** Exercises body consumption and byte limits without HTTP I/O; resolves without a value or rejects on failure. */
test("JSON parser rejects malformed, oversized and non-JSON bodies", async () => {
  /**
   * Creates a fresh body stream for each parser assertion because requests cannot be consumed twice.
   * @param body - Raw payload, including intentionally invalid JSON.
   * @param contentType - Media type to exercise.
   * @returns A new in-memory Request; sends no network traffic.
   */
  const request = (body: string, contentType = "application/json") => new Request("http://localhost", { method: "POST", body, headers: { "Content-Type": contentType } });
  assert.deepEqual(await readJson(request('{"ok":true}')), { ok: true });
  await assert.rejects(readJson(request("{")), (error: ApiError) => error.status === 400);
  await assert.rejects(readJson(request("{}", "text/plain")), (error: ApiError) => error.status === 415);
  await assert.rejects(readJson(request("x".repeat(MAX_BODY_BYTES + 1))), (error: ApiError) => error.status === 413);
});

test("JSON parser accepts a valid body exactly at the byte limit", async () => {
  const body = `"${"x".repeat(MAX_BODY_BYTES - 2)}"`;
  assert.equal(new TextEncoder().encode(body).byteLength, MAX_BODY_BYTES);
  const response = await readJson(new Request("http://localhost", { method: "POST", body, headers: { "Content-Type": "application/json" } }));
  assert.equal((response as string).length, MAX_BODY_BYTES - 2);
});

/** Tests origin checks with a temporary APP_URL; restores the environment and returns void or throws. */
test("cookie mutations reject foreign origins", () => {
  const old = process.env.APP_URL;
  process.env.APP_URL = "http://localhost:3000";
  try {
    assert.doesNotThrow(() => assertSameOrigin(new Request("http://localhost:3000", { method: "POST", headers: { Origin: "http://localhost:3000" } })));
    assert.throws(() => assertSameOrigin(new Request("http://localhost:3000", { method: "POST", headers: { Origin: "https://attacker.example" } })), ApiError);
    assert.throws(() => assertSameOrigin(new Request("http://localhost:3000", { method: "POST", headers: { "Sec-Fetch-Site": "cross-site" } })), ApiError);
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      assert.throws(() => assertSameOrigin(new Request("http://localhost:3000", { method, headers: { Origin: "https://attacker.example" } })), ApiError, method);
      assert.throws(() => assertSameOrigin(new Request("http://localhost:3000", { method })), ApiError, `${method} without Origin`);
    }
  } finally {
    if (old === undefined) delete process.env.APP_URL; else process.env.APP_URL = old;
  }
});

test("validation rejects prototype-pollution keys and deeply nested unknown fields", () => {
  for (const body of [
    JSON.parse('{"__proto__":{"isAdmin":true},"name":"Ada","email":"ada@example.com","password":"long-enough-passphrase"}'),
    JSON.parse('{"constructor":{"prototype":{"isAdmin":true}},"name":"Ada","email":"ada@example.com","password":"long-enough-passphrase"}')
  ]) assert.throws(() => credentials(body, true), ApiError);
  const nested = JSON.parse(`{"email":"deep@example.com","password":"x","extra":${"[".repeat(300)}0${"]".repeat(300)}}`);
  assert.throws(() => credentials(nested), ApiError);
});

test("endpoint adds request and no-store headers to successful responses", async () => {
  const handler = endpoint(async () => Response.json({ ok: true }));
  const response = await handler(new Request("http://localhost"), undefined);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.match(response.headers.get("X-Request-Id") ?? "", /^[0-9a-f-]{36}$/i);
});

/** Checks the shared error contract without a server; resolves without a value or rejects on assertion failure. */
test("API error responses contain status, code and request ID", async () => {
  /** Deliberately throws a client-safe rate-limit error; the wrapper must convert it into a 429 response. */
  const handler = endpoint(async () => { throw new ApiError(429, "RATE_LIMITED", "Try later.", { "Retry-After": "60" }); });
  const response = await handler(new Request("http://localhost"), undefined);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "60");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const body = await response.json();
  assert.equal(body.error.code, "RATE_LIMITED");
  assert.equal(body.error.requestId, response.headers.get("X-Request-Id"));
});

test("unexpected endpoint errors become generic 500 responses without internals", async () => {
  const handler = endpoint(async () => { throw new Error("private SQL password and stack detail"); });
  const response = await handler(new Request("http://localhost"), undefined);
  const body = await response.text();
  assert.equal(response.status, 500);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.match(body, /INTERNAL_ERROR/);
  assert.match(body, /An unexpected error occurred\./);
  assert.doesNotMatch(body, /private SQL password|stack detail|at .*\.test\.js/);
});


test("recipe sorting accepts only supported modes", () => {
  assert.equal(listParams("http://local/recipes").sort, "newest");
  assert.equal(listParams("http://local/recipes?sort=quickest").sort, "quickest");
  assert.equal(listParams("http://local/recipes?sort=newest").sort, "newest");
  for (const value of ["", "title", "quickest&sort=newest", "created_at%20DESC"]) {
    assert.throws(() => listParams("http://local/recipes?sort=" + value), ApiError);
  }
});

test("recipe list orders before pagination and binds combined filters", async t => {
  const { listRecipes } = await import("../src/lib/recipes");
  const shared = globalThis as typeof globalThis & { recipePool?: Pool };
  const previous = shared.recipePool;
  const pool = new Pool();
  shared.recipePool = pool;
  t.after(async () => { shared.recipePool = previous; await pool.end(); });
  const statements: { sql: string; values: unknown[] }[] = [];
  t.mock.method(pool, "query", async (sql: string, values: unknown[]) => {
    statements.push({ sql, values });
    return { rows: [{ data: [], total: 0 }] };
  });
  await listRecipes("http://local/recipes?sort=quickest&q=curry&tag=vegetarian&maxTime=30&page=2&limit=10");
  assert.match(statements[0].sql, /ORDER BY r.prep_minutes \+ r.cook_minutes ASC, r.created_at DESC, r.id DESC\s+LIMIT/);
  assert.deepEqual(statements[0].values, [null, "curry", "vegetarian", 30, 10, 10, null]);
  await listRecipes("http://local/recipes");
  assert.match(statements[1].sql, /ORDER BY r.created_at DESC, r.id DESC\s+LIMIT/);
  // guests never get recipes with the private tag:
  assert.match(statements[1].sql, /NOT \('private' = ANY\(r.tags\)\)/);
});

test("email changes stop after ten attempts while name-only edits still work", async t => {
  const previous = (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool;
  const pool = new Pool();
  (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = pool;
  t.after(async () => { (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = previous; await pool.end(); });
  const user = { id: "00000000-0000-4000-8000-000000000001", name: "Cook", email: "old@example.com", bio: "", createdAt: new Date(), avatarUpdatedAt: null,
    password_hash: await hashPassword("correct password") };
  let attempts = 0;
  t.mock.method(pool, "query", async (sql: string) => {
    if (sql.includes("INSERT INTO auth_rate_limits")) return { rows: [{ attempts: ++attempts, retryAfter: 900 }] };
    return { rows: [user], rowCount: 1 };
  });
  for (let i = 0; i < 10; i++) {
    await assert.rejects(updateProfile(user.id, { email: "new@example.com", currentPassword: "wrong" }), (e: ApiError) => e.status === 400);
  }
  await assert.rejects(updateProfile(user.id, { email: "new@example.com", currentPassword: "correct password" }),
    (e: ApiError) => e.status === 429 && Number(e.headers?.["Retry-After"]) > 0);
  await updateProfile(user.id, { name: "Updated" });
  assert.equal(attempts, 11);
  attempts = 0; // Model the next database rate-limit window.
  await updateProfile(user.id, { email: "new@example.com", currentPassword: "correct password" });
  assert.equal(attempts, 1);
});

test("a stale unchanged email cannot overwrite a concurrent email change", async t => {
  const previous = (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool;
  const pool = new Pool();
  (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = pool;
  t.after(async () => { (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = previous; await pool.end(); });
  const user = { id: "00000000-0000-4000-8000-000000000001", email: "old@example.com", password_hash: "hash", name: "Cook", avatarUpdatedAt: null };
  t.mock.method(pool, "query", async (sql: string, values: unknown[]) => {
    if (sql.startsWith("SELECT email")) return { rows: [user] };
    if (sql.startsWith("UPDATE users")) {
      // A concurrent request has changed the email after the SELECT.
      const guarded = /email\s*=\s*\$5/.test(sql) && values[4] === user.email;
      return guarded ? { rows: [], rowCount: 0 } : { rows: [user], rowCount: 1 };
    }
    throw new Error("Unexpected query");
  });
  await assert.rejects(updateProfile(user.id, { name: "New name", email: user.email }), (e: ApiError) => e.status === 409);
});

test("avatar reader rejects incomplete images and normalizes real images", async () => {
  const request = (body: Uint8Array) => new Request("http://local/avatar", { method: "PUT", body: new Uint8Array(body) });
  for (const invalid of [Buffer.from([255, 216, 255]), Buffer.from([137, 80, 78, 71, 0, 0, 0, 0])]) {
    await assert.rejects(readAvatar(request(invalid)), (e: ApiError) => e.status === 415);
  }
  for (const format of ["png", "jpeg", "webp"] as const) {
    const input = await sharp({ create: { width: 400, height: 300, channels: 3, background: "red" } }).toFormat(format).toBuffer();
    const result = await readAvatar(request(input));
    const metadata = await sharp(result.bytes).metadata();
    assert.equal(result.type, "image/webp");
    assert.equal(metadata.width, 256);
    assert.equal(metadata.height, 256);
  }
  const wide = await sharp({ create: { width: 9000, height: 1, channels: 3, background: "red" } }).png().toBuffer();
  await assert.rejects(readAvatar(request(wide)), (e: ApiError) => e.status === 415);
  await assert.rejects(readAvatar(request(new Uint8Array(2 * 1024 * 1024 + 1))), (e: ApiError) => e.status === 413);
});

test("comment listing bounds queries and returns the full total", async t => {
  const previous = (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool;
  const pool = new Pool();
  (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = pool;
  t.after(async () => { (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = previous; await pool.end(); });
  let sql = "";
  let values: unknown[] = [];
  t.mock.method(pool, "query", async (statement: string, params: unknown[]) => {
    sql = statement; values = params;
    return { rows: [{ data: [{ id: "comment" }], total: 21 }] };
  });
  const id = "00000000-0000-4000-8000-000000000001";
  const result = await Reflect.apply(listComments, null, [id, "http://local/comments?page=2&limit=20"]);
  assert.deepEqual(result, { data: [{ id: "comment" }], pagination: { page: 2, limit: 20, total: 21, totalPages: 2 } });
  assert.match(sql, /LIMIT \$2 OFFSET \$3/);
  assert.deepEqual(values, [id, 20, 20]);
  await assert.rejects(Reflect.apply(listComments, null, [id, "http://local/comments?limit=101"]), ApiError);
  await assert.rejects(Reflect.apply(listComments, null, [id, "http://local/comments?page=1&page=2"]), ApiError);
});

test("comment posting rejects attempts above the account limit before inserting", async t => {
  const previous = (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool;
  const pool = new Pool();
  (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = pool;
  t.after(async () => { (globalThis as typeof globalThis & { recipePool?: Pool }).recipePool = previous; await pool.end(); });
  let inserts = 0;
  t.mock.method(pool, "query", async (sql: string) => {
    if (sql.includes("INSERT INTO auth_rate_limits")) return { rows: [{ attempts: 21, retryAfter: 42 }] };
    if (sql.includes("INSERT INTO recipe_comments")) inserts++;
    return { rows: [{ id: "comment" }], rowCount: 1 };
  });
  await assert.rejects(addComment("00000000-0000-4000-8000-000000000001", "user", "Hi"), (e: ApiError) => e.status === 429);
  assert.equal(inserts, 0);
});

test("readiness fails when new profile columns or comments are missing", async t => {
  const shared = globalThis as typeof globalThis & { recipePool?: Pool };
  const previous = shared.recipePool;
  const pool = new Pool();
  shared.recipePool = pool;
  t.after(async () => { shared.recipePool = previous; await pool.end(); });
  let missing: string | null = "avatar_updated_at";
  t.mock.method(pool, "query", async (sql: string) => {
    if (missing && sql.includes(missing)) throw new Error("Missing schema");
    return { rows: [] };
  });
  assert.equal((await health()).status, 503);
  missing = "recipe_comments";
  assert.equal((await health()).status, 503);
  missing = null;
  assert.equal((await health()).status, 200);
});
