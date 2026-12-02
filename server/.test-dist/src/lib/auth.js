"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withSession = withSession;
exports.requireUser = requireUser;
exports.optionalUser = optionalUser;
exports.register = register;
exports.login = login;
exports.logout = logout;
/**
 * @module auth
 * Account and session services for auth routes and protected endpoints; persists credentials and session hashes.
 */
const node_crypto_1 = require("node:crypto");
const node_net_1 = require("node:net");
const db_1 = require("./db");
const errors_1 = require("./errors");
const password_1 = require("./password");
const validation_1 = require("./validation");
const COOKIE = "recipe_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
// Perform a real scrypt operation even when the account is absent.
const DUMMY_HASH = `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`;
/**
 * Rejects malformed cookies before a session lookup.
 * @param request - Incoming request with an optional Cookie header.
 * @returns The expected hex token, or undefined; no external side effects.
 */
function sessionToken(request) {
    const token = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}
/**
 * Limits script access to sessions and requires HTTPS in production.
 * @param token - Raw token, or an empty string when clearing a session.
 * @param age - Lifetime in seconds; zero expires the cookie.
 * @returns A Set-Cookie value without changing a response.
 */
function sessionCookie(token, age) {
    return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}
/**
 * Delivers the raw token through an HttpOnly cookie instead of the JSON body.
 * @param response - Mutable auth response.
 * @param token - Token whose hash has already been stored.
 * @returns The same response after setting its cookie header.
 */
function withSession(response, token) {
    response.headers.set("Set-Cookie", sessionCookie(token, SESSION_SECONDS));
    return response;
}
/** @param user - Stored account fields. @returns A copy with the client username alias; no writes. */
function accountUser(user) {
    return { ...user, username: user.name };
}
/**
 * Checks stored session state each time so expiry and logout take effect immediately.
 * @param request - Request carrying the session cookie.
 * @returns The authenticated account, including its private email; reads only.
 * @throws {ApiError} 401 for missing/revoked/expired sessions; database failures propagate.
 */
async function requireUser(request) {
    const token = sessionToken(request);
    if (!token)
        throw new errors_1.ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
    const result = await (0, db_1.query)(`SELECT u.id, u.name, u.email, u.created_at AS "createdAt"
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.expires_at > now()`, [(0, password_1.tokenHash)(token)]);
    if (!result.rows[0])
        throw new errors_1.ApiError(401, "UNAUTHORIZED", "Session expired. Sign in again.");
    return accountUser(result.rows[0]);
}
/**
 * Allows anonymous public reads while preserving unexpected database failures.
 * @param request - Incoming request with an optional session cookie.
 * @returns The account or null for missing/expired sessions; reads session storage only.
 */
async function optionalUser(request) {
    try {
        return await requireUser(request);
    }
    catch (error) {
        if (error instanceof errors_1.ApiError && error.status === 401)
            return null;
        throw error;
    }
}
/**
 * Uses an atomic upsert so concurrent app instances share each 15-minute attempt window.
 * @param key - Fingerprinted account or IP bucket identifier.
 * @param maximum - Maximum accepted attempts within the window.
 * @returns Resolves without a value after recording an attempt, including successful attempts.
 * @throws {ApiError} 429 above the bucket limit; database failures propagate.
 */
async function incrementLimit(key, maximum) {
    const result = await (0, db_1.query)(`
    INSERT INTO auth_rate_limits (key, attempts, reset_at) VALUES ($1, 1, now() + interval '15 minutes')
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN auth_rate_limits.reset_at <= now() THEN 1 ELSE auth_rate_limits.attempts + 1 END,
      reset_at = CASE WHEN auth_rate_limits.reset_at <= now() THEN now() + interval '15 minutes' ELSE auth_rate_limits.reset_at END
    RETURNING attempts, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - now()))))::int AS "retryAfter"
  `, [key]);
    if (result.rows[0].attempts > maximum) {
        throw new errors_1.ApiError(429, "RATE_LIMITED", "Too many attempts. Try again later.", { "Retry-After": String(result.rows[0].retryAfter) });
    }
}
/**
 * Applies the email bucket and a shared IP bucket to slow credential attacks across many emails.
 * The ingress proxy must overwrite X-Forwarded-For; otherwise clients can spoof their IP bucket.
 * @param email - Normalized account email.
 * @param action - Login or registration bucket name.
 * @param request - Incoming request carrying proxy-provided client IP headers.
 * @returns Resolves after incrementing both buckets; throws on limits or configuration failures.
 */
async function throttle(email, action, request) {
    const secret = process.env.RATE_LIMIT_SECRET;
    if (!secret || secret.length < 32)
        throw new Error("RATE_LIMIT_SECRET must contain at least 32 characters.");
    const forwarded = request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim();
    const realIp = request.headers.get("x-real-ip")?.trim();
    const candidate = forwarded || realIp || "unknown";
    const ip = (0, node_net_1.isIP)(candidate) ? candidate : "unknown";
    const ipFingerprint = (0, node_crypto_1.createHmac)("sha256", secret).update(ip).digest("hex");
    // Apply the IP bucket first so rotating email addresses cannot bypass the broad limit.
    await incrementLimit(`auth-ip:${ipFingerprint}`, 100);
    await incrementLimit(`${action}:${(0, password_1.tokenHash)(email)}`, 10);
}
/**
 * Creates an account and its first session atomically to avoid half-completed registrations.
 * @param value - Untrusted registration body.
 * @param request - Incoming request supplying the client IP for throttling.
 * @returns Safe account fields and a raw token for the route's cookie; persists account/session rows.
 * @throws {ApiError} Invalid input, throttling, or duplicate email; crypto/database failures propagate.
 */
async function register(value, request) {
    const input = (0, validation_1.credentials)(value, true);
    await throttle(input.email, "register", request);
    const passwordHash = await (0, password_1.hashPassword)(input.password);
    const token = (0, node_crypto_1.randomBytes)(32).toString("hex");
    try {
        /**
         * Keeps account creation and the first login session in the same transaction.
         * @param client - Connection owned by the transaction helper.
         * @returns The inserted account; SQL failures reject and trigger rollback of both inserts.
         */
        const user = await (0, db_1.transaction)(async (client) => {
            const result = await client.query(`INSERT INTO users (id, name, email, password_hash)
        VALUES ($1, $2, $3, $4) RETURNING id, name, email, created_at AS "createdAt"`, [(0, node_crypto_1.randomUUID)(), input.name, input.email, passwordHash]);
            await client.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '7 days')", [(0, password_1.tokenHash)(token), result.rows[0].id]);
            return result.rows[0];
        });
        return { user: accountUser(user), token };
    }
    catch (error) {
        // Other unique constraints indicate internal failures, not an email the user can correct.
        const conflict = error;
        if (conflict?.code === "23505" && conflict.constraint === "users_email_key") {
            throw new errors_1.ApiError(409, "EMAIL_IN_USE", "An account with that email already exists.");
        }
        throw error;
    }
}
/**
 * Uses generic credential failures and creates a new independently revocable session.
 * @param value - Untrusted email/password body.
 * @param request - Incoming request supplying the client IP for throttling.
 * @returns Safe account fields and a raw cookie token; records the attempt and session.
 * @throws {ApiError} Invalid input, bad credentials, or throttling; crypto/database failures propagate.
 */
async function login(value, request) {
    const input = (0, validation_1.credentials)(value);
    await throttle(input.email, "login", request);
    const result = await (0, db_1.query)(`SELECT id, name, email, created_at AS "createdAt", password_hash FROM users WHERE email = $1`, [input.email]);
    const found = result.rows[0];
    const valid = await (0, password_1.verifyPassword)(input.password, found?.password_hash ?? DUMMY_HASH);
    if (!found || !valid)
        throw new errors_1.ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    const token = (0, node_crypto_1.randomBytes)(32).toString("hex");
    await (0, db_1.query)("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '7 days')", [(0, password_1.tokenHash)(token), found.id]);
    // Credential storage details must never reach the JSON response.
    const { password_hash: _passwordHash, ...user } = found;
    return { user: accountUser(user), token };
}
/**
 * Invalidates server-side access as well as clearing the browser cookie; retries are allowed.
 * @param request - Request with an optional session cookie.
 * @returns A 204 response after revocation, with an expired cookie.
 * @throws {Error} Database failures propagate when revoking a token.
 */
async function logout(request) {
    const token = sessionToken(request);
    if (token)
        await (0, db_1.query)("DELETE FROM sessions WHERE token_hash = $1", [(0, password_1.tokenHash)(token)]);
    return new Response(null, { status: 204, headers: { "Set-Cookie": sessionCookie("", 0) } });
}
