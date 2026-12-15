"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * @module integration-tests
 * Verifies API behaviour against a real server and disposable PostgreSQL database supplied through TEST_* env vars.
 * Creates test accounts/recipes, mutates sessions, then removes accounts; assertions and external failures fail the run.
 */
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = require("node:crypto");
const pg_1 = require("pg");
const db_1 = require("../src/lib/db");
// Opt-in: start a separate API process against the same disposable test database.
/**
 * Exercises one ordered lifecycle so later checks can use accounts and recipes created earlier.
 * @param t - Node test context for awaited subtests and teardown.
 * @returns Resolves after the lifecycle; assertions fail on unexpected responses or database state.
 */
(0, node_test_1.default)("PostgreSQL-backed account, recipe and saved-recipe lifecycle", async (t) => {
    const base = process.env.TEST_BASE_URL;
    const database = process.env.TEST_DATABASE_URL;
    strict_1.default.ok(base && database, "Set TEST_BASE_URL and TEST_DATABASE_URL. See README testing instructions.");
    // Unique emails isolate this run from other test runs and bound teardown to data created here.
    const prefix = (0, node_crypto_1.randomUUID)();
    const unknownEmail = `${prefix}-unknown@example.com`;
    const emails = [`${prefix}-author@example.com`, `${prefix}-reader@example.com`, unknownEmail];
    const rateLimitSecret = process.env.RATE_LIMIT_SECRET;
    strict_1.default.ok(rateLimitSecret && rateLimitSecret.length >= 32, "Set RATE_LIMIT_SECRET for the test server and test runner.");
    const ipSuffix = prefix.replaceAll("-", "");
    const testIp = `2001:0db8:${ipSuffix.slice(0, 4)}:${ipSuffix.slice(4, 8)}:${ipSuffix.slice(8, 12)}:${ipSuffix.slice(12, 16)}:${ipSuffix.slice(16, 20)}:${ipSuffix.slice(20, 24)}`;
    const pool = new pg_1.Pool({ connectionString: database });
    const password = "integration-test-passphrase";
    let authorCookie = "";
    let readerCookie = "";
    let recipeId = "";
    let recipeUuid = "";
    let authorId = "";
    let readerId = "";
    /**
     * Sends requests with the same origin and cookie rules expected from a normal API client.
     * @param path - API path relative to the test server.
     * @param method - HTTP verb, defaulting to GET.
     * @param body - Optional value serialized as JSON.
     * @param cookie - Optional cookie captured from a previous authentication response.
     * @returns The HTTP response; writes may mutate the test database and network failures reject.
     */
    async function api(path, method = "GET", body, cookie) {
        return fetch(new URL(path, base), {
            method,
            headers: { Origin: new URL(base).origin, "X-Forwarded-For": testIp, ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
    }
    /** Removes only this run's accounts and cascaded records; always closes the pool, but SQL failures reject. */
    t.after(async () => {
        try {
            await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [emails]);
            const rateKeys = emails.flatMap(email => ["login", "register"].map(action => `${action}:${(0, node_crypto_1.createHash)("sha256").update(email).digest("hex")}`));
            const ipRateKey = `auth-ip:${(0, node_crypto_1.createHmac)("sha256", rateLimitSecret).update(testIp).digest("hex")}`;
            await pool.query("DELETE FROM auth_rate_limits WHERE key = ANY($1::text[])", [[...rateKeys, ipRateKey]]);
        }
        finally {
            await pool.end();
        }
    });
    /** Establishes two identities for later ownership checks; stores cookies/IDs and rejects on failed assertions. */
    await t.test("registration, case-insensitive uniqueness and session authentication", async () => {
        strict_1.default.equal((await api("/api/health")).status, 200);
        for (const invalid of [
            { name: "Author", email: emails[0], password: "short" },
            { name: "Author", email: "invalid-email", password },
            { name: "Author", email: emails[0], password, extra: "rejected" }
        ])
            strict_1.default.equal((await api("/api/auth/register", "POST", invalid)).status, 400);
        const author = await api("/api/auth/register", "POST", { username: "Author", email: emails[0], password });
        strict_1.default.equal(author.status, 201, await author.clone().text());
        const setCookie = author.headers.get("set-cookie");
        authorCookie = setCookie.split(";")[0];
        strict_1.default.match(setCookie, /HttpOnly/i);
        strict_1.default.match(setCookie, /SameSite=Lax/i);
        strict_1.default.match(setCookie, /Path=\//i);
        strict_1.default.match(setCookie, /Max-Age=604800/i);
        if (process.env.TEST_EXPECT_SECURE === "true")
            strict_1.default.match(setCookie, /; Secure(?:;|$)/i);
        const user = (await author.json()).data;
        authorId = user.id;
        strict_1.default.equal(user.username, "Author");
        strict_1.default.equal(user.name, "Author");
        strict_1.default.equal("password_hash" in user, false);
        strict_1.default.equal((await pool.query("SELECT id FROM users WHERE id = $1", [authorId])).rowCount, 1, "Test server must use TEST_DATABASE_URL");
        strict_1.default.equal((await api("/api/auth/register", "POST", { name: "Duplicate", email: ` ${emails[0].toUpperCase()} `, password })).status, 409);
        const stored = await pool.query("SELECT u.password_hash, s.token_hash FROM users u JOIN sessions s ON s.user_id = u.id WHERE u.id = $1", [authorId]);
        const rawToken = authorCookie.split("=")[1];
        strict_1.default.equal(stored.rowCount, 1);
        strict_1.default.notEqual(stored.rows[0].password_hash, password);
        strict_1.default.match(stored.rows[0].password_hash, /^scrypt:/);
        strict_1.default.equal(stored.rows[0].token_hash, (0, node_crypto_1.createHash)("sha256").update(rawToken).digest("hex"));
        strict_1.default.notEqual(stored.rows[0].token_hash, rawToken);
        strict_1.default.doesNotMatch(JSON.stringify(user), /password|token/i);
        const reader = await api("/api/auth/register", "POST", { name: "Reader", email: emails[1], password });
        strict_1.default.equal(reader.status, 201);
        readerCookie = reader.headers.get("set-cookie").split(";")[0];
        readerId = (await reader.json()).data.id;
        strict_1.default.equal((await api("/api/auth/me", "GET", undefined, authorCookie)).status, 200);
        strict_1.default.equal((await api("/api/auth/me")).status, 401);
        const tampered = `${authorCookie.slice(0, -1)}${authorCookie.endsWith("0") ? "1" : "0"}`;
        strict_1.default.equal((await api("/api/auth/me", "GET", undefined, tampered)).status, 401);
        const badPassword = await api("/api/auth/login", "POST", { email: emails[0], password: "incorrect" });
        const unknownLogin = await api("/api/auth/login", "POST", { email: unknownEmail, password });
        const badBody = await badPassword.json();
        const unknownBody = await unknownLogin.json();
        strict_1.default.equal(badPassword.status, 401);
        strict_1.default.equal(unknownLogin.status, badPassword.status);
        strict_1.default.equal(unknownBody.error.code, badBody.error.code);
        strict_1.default.equal(unknownBody.error.message, badBody.error.message);
        const login = await api("/api/auth/login", "POST", { email: emails[0], password });
        strict_1.default.equal(login.status, 200, await login.clone().text());
        strict_1.default.match(login.headers.get("set-cookie"), /HttpOnly/i);
        strict_1.default.equal((await api("/api/auth/me", "GET", undefined, login.headers.get("set-cookie").split(";")[0])).status, 200);
        const logoutNoSession = await api("/api/auth/logout", "POST");
        strict_1.default.equal(logoutNoSession.status, 204);
        strict_1.default.match(logoutNoSession.headers.get("set-cookie"), /Max-Age=0/i);
    });
    /** Persists one recipe and checks filter/count consistency, including empty pages; rejects on failure. */
    await t.test("create, read, search and paginate recipes", async () => {
        const input = { title: "Tomato pasta", description: "Simple dinner", ingredients: [{ name: "Tomatoes", quantity: "2", unit: "" }], instructions: ["Cook tomatoes.", "Add pasta."], prepMinutes: 5, cookMinutes: 15, servings: 2, difficulty: "easy", tags: ["Vegetarian"] };
        strict_1.default.equal((await api("/api/recipes", "POST", input)).status, 401);
        strict_1.default.equal((await api("/api/recipes", "POST", { ...input, authorId }, authorCookie)).status, 400);
        strict_1.default.equal((await api("/api/recipes", "POST", { ...input, servings: 0 }, authorCookie)).status, 400);
        strict_1.default.equal((await api("/api/recipes", "POST", { title: "Incomplete" }, authorCookie)).status, 400);
        const created = await api("/api/recipes", "POST", input, authorCookie);
        strict_1.default.equal(created.status, 201, await created.clone().text());
        const recipe = (await created.json()).data;
        recipeId = recipe.id;
        recipeUuid = recipe.uuid;
        strict_1.default.equal(typeof recipe.id, "number");
        strict_1.default.equal(recipe.time, 20);
        strict_1.default.equal(recipe.difficulty, "Easy");
        strict_1.default.equal(recipe.totalMinutes, 20);
        strict_1.default.equal(typeof recipe.author, "string");
        strict_1.default.equal(recipe.authorDetails.name, "Author");
        strict_1.default.equal("email" in recipe.authorDetails, false);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`)).status, 200);
        strict_1.default.equal((await api(`/api/recipes/${recipeUuid}`)).status, 200);
        strict_1.default.equal((await api("/api/recipes/9223372036854775807")).status, 404);
        strict_1.default.equal((await api("/api/recipes/not-a-uuid")).status, 400);
        const readerRecipe = await api("/api/recipes", "POST", {
            title: "Lentil soup", ingredients: [{ name: "Lentils", quantity: "1", unit: "cup" }],
            instructions: ["Cook lentils."], prepMinutes: 10, cookMinutes: 50, servings: 4,
            difficulty: "medium", tags: ["vegan"]
        }, readerCookie);
        strict_1.default.equal(readerRecipe.status, 201, await readerRecipe.clone().text());
        const list = await (await api(`/api/recipes?q=tomato&tag=vegetarian&maxTime=20&authorId=${authorId}&limit=1`)).json();
        strict_1.default.equal(list.pagination.total, 1);
        strict_1.default.equal(list.data[0].id, recipeId);
        strict_1.default.equal((await (await api(`/api/recipes?q=tomato&authorId=${authorId}`)).json()).pagination.total, 1, "full-text query should match title terms");
        strict_1.default.equal((await (await api(`/api/recipes?tag=veget&authorId=${authorId}`)).json()).pagination.total, 0, "tag filtering must match the entire tag");
        strict_1.default.equal((await (await api(`/api/recipes?q=tomato&tag=vegan&authorId=${authorId}`)).json()).pagination.total, 0, "filters should combine with AND");
        strict_1.default.equal((await (await api(`/api/recipes?q=notfound&authorId=${authorId}`)).json()).pagination.total, 0);
        const emptyPage = await (await api(`/api/recipes?authorId=${authorId}&page=2&limit=1`)).json();
        strict_1.default.equal(emptyPage.pagination.total, 1);
        strict_1.default.deepEqual(emptyPage.data, []);
        strict_1.default.equal((await api("/api/recipes?page=0")).status, 400);
        strict_1.default.equal((await api("/api/recipes?page=100001")).status, 400);
        strict_1.default.equal((await api("/api/recipes?limit=0")).status, 400);
        strict_1.default.equal((await api("/api/recipes?limit=101")).status, 400);
        strict_1.default.equal((await (await api("/api/me/recipes", "GET", undefined, readerCookie)).json()).pagination.total, 1);
        strict_1.default.equal((await (await api("/api/me/recipes", "GET", undefined, authorCookie)).json()).pagination.total, 1);
        strict_1.default.equal((await (await api(`/api/me/recipes?authorId=${authorId}`, "GET", undefined, readerCookie)).json()).pagination.total, 0);
        strict_1.default.equal((await (await api(`/api/me/recipes?authorId=${readerId}`, "GET", undefined, authorCookie)).json()).pagination.total, 0);
    });
    /** Uses the second account to detect ownership bypasses; patches the recipe and rejects on assertion failure. */
    await t.test("ownership, partial updates and validation", async () => {
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`, "PATCH", { title: "Stolen" }, readerCookie)).status, 404);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`, "DELETE", undefined, readerCookie)).status, 404);
        strict_1.default.equal((await api(`/api/recipes/${recipeUuid}`, "PATCH", { title: "Stolen by UUID" }, readerCookie)).status, 404);
        strict_1.default.equal((await api(`/api/recipes/${recipeUuid}`, "DELETE", undefined, readerCookie)).status, 404);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`, "PATCH", { servings: 0 }, authorCookie)).status, 400);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`, "PATCH", {}, authorCookie)).status, 400);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`, "PATCH", { authorId }, authorCookie)).status, 400);
        const changed = await api(`/api/recipes/${recipeId}`, "PATCH", { title: "Updated pasta" }, authorCookie);
        strict_1.default.equal(changed.status, 200);
        const data = (await changed.json()).data;
        strict_1.default.equal(data.title, "Updated pasta");
        strict_1.default.equal(data.ingredients.length, 1);
        strict_1.default.equal((await api("/api/recipes?limit=1000")).status, 400);
        strict_1.default.equal((await api("/api/recipes/not-a-uuid")).status, 400);
        const foreign = await fetch(new URL(`/api/recipes/${recipeId}`, base), { method: "DELETE", headers: { Origin: "https://attacker.example", Cookie: authorCookie } });
        strict_1.default.equal(foreign.status, 403);
    });
    await t.test("injection, XSS, prototype pollution and response-header security checks", async () => {
        const searchInjection = await api("/api/recipes?q=" + encodeURIComponent("' OR 1=1 --"));
        strict_1.default.equal(searchInjection.status, 200, await searchInjection.clone().text());
        strict_1.default.equal((await api("/api/recipes?tag=" + encodeURIComponent("' OR 1=1 --"))).status, 200);
        strict_1.default.equal((await api("/api/recipes/1%20OR%201%3D1")).status, 400);
        strict_1.default.equal((await api("/api/recipes?authorId=" + encodeURIComponent("' OR 1=1 --"))).status, 400);
        strict_1.default.equal((await api("/api/auth/login", "POST", { email: "' OR 1=1 --", password })).status, 400);
        for (const key of ["__proto__", "constructor"]) {
            const body = JSON.parse(`{"${key}":{"isAdmin":true},"email":"${prefix}-${key}@example.com","name":"Intruder","password":"${password}"}`);
            strict_1.default.equal((await api("/api/auth/register", "POST", body)).status, 400, `${key} must be rejected`);
        }
        const deeplyNested = JSON.parse(`{"email":"deep@example.com","name":"Deep","password":"${password}","extra":${"[".repeat(300)}0${"]".repeat(300)}}`);
        strict_1.default.equal((await api("/api/auth/register", "POST", deeplyNested)).status, 400);
        const xss = "<script>alert('xss')</script>";
        const stored = await api("/api/recipes", "POST", {
            title: xss, description: "<img src=x onerror=alert(1)>", ingredients: [{ name: "x", quantity: "1" }],
            instructions: ["x"], prepMinutes: 0, cookMinutes: 0, servings: 1, difficulty: "easy"
        }, authorCookie);
        strict_1.default.equal(stored.status, 201, await stored.clone().text());
        const xssRecipe = (await stored.json()).data;
        strict_1.default.equal(xssRecipe.title, xss);
        strict_1.default.equal((await (await api(`/api/recipes/${xssRecipe.id}`)).json()).data.description, "<img src=x onerror=alert(1)>");
        const health = await api("/api/health");
        strict_1.default.equal(health.headers.get("x-content-type-options"), "nosniff");
        strict_1.default.equal(health.headers.get("referrer-policy"), "no-referrer");
        strict_1.default.equal(health.headers.get("x-frame-options"), "DENY");
        strict_1.default.match(health.headers.get("content-security-policy") ?? "", /default-src 'none'/);
        const error = await api("/api/recipes/not-a-uuid");
        const errorText = await error.text();
        strict_1.default.equal(error.status, 400);
        strict_1.default.doesNotMatch(errorText, /stack|node_modules|\.ts:\d+|SELECT .* FROM/i);
    });
    await t.test("likes are authenticated, retryable, isolated and visible in recipe responses", async () => {
        const path = `/api/recipes/${recipeId}/like`;
        const detail = async (cookie) => (await (await api(`/api/recipes/${recipeId}`, "GET", undefined, cookie)).json()).data;
        strict_1.default.equal((await detail()).likeCount, 0);
        strict_1.default.equal((await detail()).likedByMe, false);
        for (const method of ["PUT", "DELETE"]) {
            strict_1.default.equal((await api(path, method)).status, 401);
            strict_1.default.equal((await api("/api/recipes/invalid/like", method, undefined, readerCookie)).status, 400);
            strict_1.default.equal((await api(`/api/recipes/${(0, node_crypto_1.randomUUID)()}/like`, method, undefined, readerCookie)).status, 404);
            strict_1.default.equal((await api("/api/recipes/9223372036854775807/like", method, undefined, readerCookie)).status, 404);
        }
        const concurrent = await Promise.all(Array.from({ length: 5 }, () => api(path, "PUT", undefined, readerCookie)));
        strict_1.default.ok(concurrent.every(response => response.status === 204));
        strict_1.default.equal((await detail()).likeCount, 1);
        strict_1.default.equal((await detail()).likedByMe, false);
        strict_1.default.equal((await detail(readerCookie)).likedByMe, true);
        strict_1.default.equal((await detail(authorCookie)).likedByMe, false);
        strict_1.default.equal((await api(`/api/recipes/${recipeUuid}/like`, "PUT", undefined, authorCookie)).status, 204);
        strict_1.default.equal((await detail()).likeCount, 2);
        const list = (await (await api(`/api/recipes?authorId=${authorId}`, "GET", undefined, readerCookie)).json()).data;
        strict_1.default.equal(list.find((recipe) => recipe.id === recipeId).likedByMe, true);
        strict_1.default.equal(list.find((recipe) => recipe.id === recipeId).likeCount, 2);
        const own = (await (await api("/api/me/recipes", "GET", undefined, authorCookie)).json()).data;
        strict_1.default.equal(own.find((recipe) => recipe.id === recipeId).likedByMe, true);
        strict_1.default.equal((await (await api("/api/me/favorites", "GET", undefined, readerCookie)).json()).pagination.total, 0);
        for (let attempt = 0; attempt < 2; attempt++)
            strict_1.default.equal((await api(path, "DELETE", undefined, readerCookie)).status, 204);
        strict_1.default.equal((await detail(readerCookie)).likedByMe, false);
        strict_1.default.equal((await detail(authorCookie)).likedByMe, true);
        strict_1.default.equal((await detail()).likeCount, 1);
        const patched = await api(`/api/recipes/${recipeId}`, "PATCH", { servings: 3 }, authorCookie);
        strict_1.default.equal((await patched.json()).data.likedByMe, true);
        strict_1.default.equal((await detail(`recipe_session=${"f".repeat(64)}`)).likedByMe, false);
        strict_1.default.equal((await api(path, "PUT", undefined, `recipe_session=${"f".repeat(64)}`)).status, 401);
        const blocked = await fetch(new URL(path, base), { method: "PUT", headers: { Origin: "https://untrusted.example", Cookie: readerCookie } });
        strict_1.default.equal(blocked.status, 403);
    });
    /** Exercises retryable favorites and cascade deletion; removes the recipe and rejects on failure. */
    await t.test("favorites are idempotent, private and cascade on recipe deletion", async () => {
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "PUT")).status, 401);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "PUT", undefined, readerCookie)).status, 204);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "PUT", undefined, readerCookie)).status, 204);
        const saved = await pool.query(`SELECT count(*)::int AS count FROM favorites f
      JOIN recipes r ON r.id = f.recipe_id WHERE f.user_id = $1 AND r.public_id = $2`, [readerId, recipeId]);
        strict_1.default.equal(saved.rows[0].count, 1, "repeated PUT must persist exactly one favorite");
        strict_1.default.equal((await (await api("/api/me/favorites", "GET", undefined, readerCookie)).json()).pagination.total, 1);
        strict_1.default.equal((await (await api("/api/me/favorites", "GET", undefined, authorCookie)).json()).pagination.total, 0);
        strict_1.default.equal((await api(`/api/me/favorites?authorId=${authorId}`, "GET", undefined, authorCookie).then(response => response.json())).pagination.total, 0);
        strict_1.default.equal((await api("/api/recipes/9223372036854775807/favorite", "PUT", undefined, readerCookie)).status, 404);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "DELETE", undefined, readerCookie)).status, 204);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "DELETE", undefined, readerCookie)).status, 204);
        const removed = await pool.query("SELECT count(*)::int AS count FROM favorites WHERE user_id = $1", [readerId]);
        strict_1.default.equal(removed.rows[0].count, 0, "repeated DELETE must leave no favorite row");
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "PUT", undefined, readerCookie)).status, 204);
        const cascadeEmail = `${prefix}-cascade@example.com`;
        emails.push(cascadeEmail);
        const account = await api("/api/auth/register", "POST", { name: "Cascade", email: cascadeEmail, password });
        strict_1.default.equal(account.status, 201, await account.clone().text());
        const cascadeUser = (await account.json()).data;
        const cascadeCookie = account.headers.get("set-cookie").split(";")[0];
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/like`, "PUT", undefined, cascadeCookie)).status, 204);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "PUT", undefined, cascadeCookie)).status, 204);
        const beforeDelete = await pool.query(`SELECT
      (SELECT count(*)::int FROM sessions WHERE user_id = $1) AS sessions,
      (SELECT count(*)::int FROM favorites WHERE user_id = $1) AS favorites`, [cascadeUser.id]);
        strict_1.default.equal(beforeDelete.rows[0].sessions, 1);
        strict_1.default.equal(beforeDelete.rows[0].favorites, 1);
        await pool.query("DELETE FROM users WHERE id = $1", [cascadeUser.id]);
        strict_1.default.equal((await pool.query("SELECT 1 FROM recipe_likes WHERE user_id = $1", [cascadeUser.id])).rowCount, 0);
        const afterDelete = await pool.query(`SELECT
      (SELECT count(*)::int FROM sessions WHERE user_id = $1) AS sessions,
      (SELECT count(*)::int FROM favorites WHERE user_id = $1) AS favorites`, [cascadeUser.id]);
        strict_1.default.equal(afterDelete.rows[0].sessions, 0);
        strict_1.default.equal(afterDelete.rows[0].favorites, 0);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`, "DELETE", undefined, authorCookie)).status, 204);
        strict_1.default.equal((await pool.query("SELECT 1 FROM recipe_likes WHERE recipe_id = $1", [recipeUuid])).rowCount, 0);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}`)).status, 404);
        strict_1.default.equal((await (await api("/api/me/favorites", "GET", undefined, readerCookie)).json()).pagination.total, 0);
        strict_1.default.equal((await api(`/api/recipes/${recipeId}/favorite`, "PUT", undefined, readerCookie)).status, 404);
    });
    /** Changes stored expiry directly to avoid waiting seven days; checks revocation and rejects on failure. */
    await t.test("logout revokes sessions and expired sessions cannot authenticate", async () => {
        strict_1.default.equal((await api("/api/auth/logout", "POST", undefined, authorCookie)).status, 204);
        strict_1.default.equal((await api("/api/auth/me", "GET", undefined, authorCookie)).status, 401);
        const login = await api("/api/auth/login", "POST", { email: emails[0], password });
        strict_1.default.equal(login.status, 200);
        const cookie = login.headers.get("set-cookie").split(";")[0];
        await pool.query("UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1", [authorId]);
        strict_1.default.equal((await api("/api/auth/me", "GET", undefined, cookie)).status, 401);
        strict_1.default.equal((await api("/api/auth/me", "GET", undefined, `${"recipe_session="}${"f".repeat(64)}`)).status, 401);
    });
    /** Records failed logins to test the shared database limit; leaves rate-limit rows for cleanup and rejects on failure. */
    await t.test("login throttling persists in PostgreSQL", async () => {
        for (let attempt = 0; attempt < 10; attempt++) {
            strict_1.default.equal((await api("/api/auth/login", "POST", { email: emails[1], password: "wrong" })).status, 401);
        }
        const blocked = await api("/api/auth/login", "POST", { email: emails[1], password: "wrong" });
        strict_1.default.equal(blocked.status, 429);
        strict_1.default.ok(Number(blocked.headers.get("retry-after")) > 0);
        const emailKey = `login:${(0, node_crypto_1.createHash)("sha256").update(emails[1]).digest("hex")}`;
        await pool.query("UPDATE auth_rate_limits SET reset_at = now() - interval '1 second' WHERE key = $1", [emailKey]);
        const reset = await api("/api/auth/login", "POST", { email: emails[1], password });
        strict_1.default.equal(reset.status, 200, await reset.clone().text());
    });
    await t.test("database constraints, migration history, numeric IDs and root API index", async () => {
        const migrations = await pool.query("SELECT name, checksum FROM schema_migrations ORDER BY name");
        strict_1.default.deepEqual(migrations.rows.map(row => row.name), ["001_initial.sql", "002_recipe_public_ids.sql", "003_import_foodcom_recipes.sql", "004_recipe_likes.sql", "005_recipe_comments.sql"]);
        strict_1.default.ok(migrations.rows.every(row => /^[a-f0-9]{64}$/.test(row.checksum)));
        const ids = await pool.query("SELECT count(*)::int AS count, count(DISTINCT public_id)::int AS unique_count FROM recipes");
        strict_1.default.equal(ids.rows[0].count, ids.rows[0].unique_count);
        const favoritesKey = await pool.query(`SELECT conname AS constraint_name FROM pg_constraint
      WHERE conrelid = 'favorites'::regclass AND contype = 'p'`);
        strict_1.default.equal(favoritesKey.rows.length, 1);
        strict_1.default.deepEqual((await pool.query("SELECT CASE WHEN current_database() = $1 THEN 'test-db' ELSE 'wrong-db' END AS path", [new URL(database).pathname.slice(1)])).rows[0].path, "test-db");
        const index = await api("/");
        strict_1.default.equal(index.status, 200);
        const body = await index.json();
        strict_1.default.equal(body.name, "Recipes API");
        strict_1.default.equal(body.endpoints.health, "/api/health");
        strict_1.default.equal(body.endpoints.recipes, "/api/recipes");
    });
    await t.test("migrations apply from an explicitly configured empty database", async (t) => {
        const freshDatabase = process.env.TEST_MIGRATION_DATABASE_URL;
        if (!freshDatabase) {
            t.skip("Set TEST_MIGRATION_DATABASE_URL to a separate empty disposable database.");
            return;
        }
        strict_1.default.notEqual(freshDatabase, database, "migration smoke test requires a database separate from TEST_DATABASE_URL");
        const freshPool = new pg_1.Pool({ connectionString: freshDatabase });
        try {
            const state = await freshPool.query(`SELECT
        to_regclass('public.users')::text AS users_table,
        to_regclass('public.schema_migrations')::text AS migration_table`);
            strict_1.default.equal(state.rows[0].users_table, null, "migration database must be empty");
            strict_1.default.equal(state.rows[0].migration_table, null, "migration database must be empty");
            const env = { ...process.env, DATABASE_URL: freshDatabase, DATABASE_URL_UNPOOLED: freshDatabase };
            const run = () => (0, node_child_process_1.execFileSync)(process.execPath, ["--experimental-strip-types", "scripts/migrate.ts"], {
                cwd: process.cwd(), env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
            });
            strict_1.default.match(run(), /Applied 001_initial\.sql/);
            strict_1.default.match(run(), /Database is up to date/);
            const migrations = await freshPool.query("SELECT name FROM schema_migrations ORDER BY name");
            strict_1.default.deepEqual(migrations.rows.map(row => row.name), ["001_initial.sql", "002_recipe_public_ids.sql", "003_import_foodcom_recipes.sql", "004_recipe_likes.sql", "005_recipe_comments.sql"]);
            const publicId = await freshPool.query(`SELECT is_identity FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'recipes' AND column_name = 'public_id'`);
            strict_1.default.equal(publicId.rows[0].is_identity, "YES");
        }
        finally {
            await freshPool.end();
        }
    });
    await t.test("health reports unavailable when pointed at a down-database test server", async (t) => {
        const downBase = process.env.TEST_DOWN_BASE_URL;
        if (!downBase) {
            t.skip("Set TEST_DOWN_BASE_URL to a server started with an unreachable test database.");
            return;
        }
        const response = await fetch(new URL("/api/health", downBase));
        strict_1.default.equal(response.status, 503);
    });
    await t.test("migration reruns are a no-op and checksum mismatches fail", async () => {
        // Override both URLs so a local Neon production URL cannot leak into test migrations.
        const env = { ...process.env, DATABASE_URL: database, DATABASE_URL_UNPOOLED: database };
        const runMigration = () => (0, node_child_process_1.execFileSync)(process.execPath, ["--experimental-strip-types", "scripts/migrate.ts"], {
            cwd: process.cwd(), env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
        });
        strict_1.default.match(runMigration(), /Database is up to date/);
        const migrationName = "001_initial.sql";
        const previous = await pool.query("SELECT checksum FROM schema_migrations WHERE name = $1", [migrationName]);
        strict_1.default.equal(previous.rowCount, 1);
        const originalChecksum = previous.rows[0].checksum;
        try {
            await pool.query("UPDATE schema_migrations SET checksum = $1 WHERE name = $2", ["0".repeat(64), migrationName]);
            let mismatch;
            try {
                runMigration();
            }
            catch (error) {
                mismatch = error;
            }
            strict_1.default.ok(mismatch, "migration runner should reject a changed checksum");
            strict_1.default.match(String(mismatch.stderr), /Applied migration changed: 001_initial\.sql/);
        }
        finally {
            await pool.query("UPDATE schema_migrations SET checksum = $1 WHERE name = $2", [originalChecksum, migrationName]);
        }
    });
    await t.test("migration runner waits for the advisory lock", async () => {
        const lockClient = await pool.connect();
        await lockClient.query("SELECT pg_advisory_lock(6192026)");
        const child = (0, node_child_process_1.spawn)(process.execPath, ["--experimental-strip-types", "scripts/migrate.ts"], {
            cwd: process.cwd(), env: { ...process.env, DATABASE_URL: database, DATABASE_URL_UNPOOLED: database }, stdio: ["ignore", "pipe", "pipe"]
        });
        let childOutput = "";
        child.stdout.setEncoding("utf8").on("data", chunk => { childOutput += chunk; });
        child.stderr.setEncoding("utf8").on("data", chunk => { childOutput += chunk; });
        let waiting = false;
        try {
            for (let attempt = 0; attempt < 40 && !waiting; attempt++) {
                const activity = await lockClient.query(`SELECT 1 FROM pg_stat_activity
          WHERE pid <> pg_backend_pid() AND datname = current_database()
            AND query LIKE '%pg_advisory_lock(6192026)%' AND wait_event_type = 'Lock' LIMIT 1`);
                waiting = activity.rowCount === 1;
                if (!waiting)
                    await new Promise(resolve => setTimeout(resolve, 50));
            }
        }
        finally {
            await lockClient.query("SELECT pg_advisory_unlock(6192026)");
            lockClient.release();
        }
        const exitCode = await new Promise((resolve, reject) => {
            if (child.exitCode !== null)
                resolve(child.exitCode);
            else {
                child.once("error", reject);
                child.once("exit", code => resolve(code));
            }
        });
        strict_1.default.equal(waiting, true, "migration process should wait on the advisory lock");
        strict_1.default.equal(exitCode, 0, childOutput);
        strict_1.default.match(childOutput, /Database is up to date/);
    });
    await t.test("transaction helper rolls back and releases a usable connection", async () => {
        const originalDatabaseUrl = process.env.DATABASE_URL;
        process.env.DATABASE_URL = database;
        try {
            await strict_1.default.rejects((0, db_1.transaction)(async (client) => {
                await client.query("SELECT 1");
                throw new Error("expected transaction rollback");
            }), /expected transaction rollback/);
            const result = await (0, db_1.query)("SELECT 42::int AS value");
            strict_1.default.equal(result.rows[0].value, 42);
        }
        finally {
            if (originalDatabaseUrl === undefined)
                delete process.env.DATABASE_URL;
            else
                process.env.DATABASE_URL = originalDatabaseUrl;
        }
    });
    await t.test("cleanup removes expired rows but keeps active sessions and rate limits", async () => {
        const expiredTokenHash = (0, node_crypto_1.createHash)("sha256").update(`${prefix}-expired-session`).digest("hex");
        const activeTokenHash = (0, node_crypto_1.createHash)("sha256").update(`${prefix}-active-session`).digest("hex");
        const expiredLimitKey = `test-expired:${prefix}`;
        const activeLimitKey = `test-active:${prefix}`;
        await pool.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $3, now() - interval '1 minute'), ($2, $3, now() + interval '1 hour')", [expiredTokenHash, activeTokenHash, authorId]);
        await pool.query("INSERT INTO auth_rate_limits (key, attempts, reset_at) VALUES ($1, 1, now() - interval '1 minute'), ($2, 1, now() + interval '1 hour')", [expiredLimitKey, activeLimitKey]);
        try {
            const result = (0, node_child_process_1.execFileSync)(process.execPath, ["--experimental-strip-types", "scripts/cleanup.ts"], {
                cwd: process.cwd(), env: { ...process.env, DATABASE_URL: database, DATABASE_URL_UNPOOLED: database }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
            });
            strict_1.default.match(result, /Removed/);
            strict_1.default.equal((await pool.query("SELECT 1 FROM sessions WHERE token_hash = $1", [expiredTokenHash])).rowCount, 0);
            strict_1.default.equal((await pool.query("SELECT 1 FROM sessions WHERE token_hash = $1", [activeTokenHash])).rowCount, 1);
            strict_1.default.equal((await pool.query("SELECT 1 FROM auth_rate_limits WHERE key = $1", [expiredLimitKey])).rowCount, 0);
            strict_1.default.equal((await pool.query("SELECT 1 FROM auth_rate_limits WHERE key = $1", [activeLimitKey])).rowCount, 1);
        }
        finally {
            await pool.query("DELETE FROM sessions WHERE token_hash IN ($1, $2)", [expiredTokenHash, activeTokenHash]);
            await pool.query("DELETE FROM auth_rate_limits WHERE key = ANY($1::text[])", [[expiredLimitKey, activeLimitKey]]);
        }
    });
});
