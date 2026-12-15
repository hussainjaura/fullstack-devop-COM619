/**
 * @module auth
 * Account and session services for auth routes and protected endpoints; persists credentials and session hashes.
 */
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { query, transaction } from "./db";
import { ApiError } from "./errors";
import { hashPassword, tokenHash, verifyPassword } from "./password";
import { credentials } from "./validation";
import { avatarUrl } from "./profile";

const COOKIE = "recipe_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
// Perform a real scrypt operation even when the account is absent.
const DUMMY_HASH = `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`;

/**
 * Rejects malformed cookies before a session lookup.
 * @param request - Incoming request with an optional Cookie header.
 * @returns The expected hex token, or undefined; no external side effects.
 */
function sessionToken(request: Request): string | undefined {
  const token = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}

/**
 * Limits script access to sessions and requires HTTPS in production.
 * @param token - Raw token, or an empty string when clearing a session.
 * @param age - Lifetime in seconds; zero expires the cookie.
 * @returns A Set-Cookie value without changing a response.
 */
function sessionCookie(token: string, age: number): string {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

/**
 * Delivers the raw token through an HttpOnly cookie instead of the JSON body.
 * @param response - Mutable auth response.
 * @param token - Token whose hash has already been stored.
 * @returns The same response after setting its cookie header.
 */
export function withSession(response: Response, token: string): Response {
  response.headers.set("Set-Cookie", sessionCookie(token, SESSION_SECONDS));
  return response;
}

type AccountRow = { id: string; name: string; email: string; createdAt: Date; avatarUpdatedAt?: Date | null };
export interface User extends Omit<AccountRow, "avatarUpdatedAt"> { username: string; avatarUrl: string | null }

/** @param user - Stored account fields. @returns A copy with the client username alias; no writes. */
function accountUser(user: AccountRow): User {
  // the header and comments need the picture so it comes back with the user now:
  const { avatarUpdatedAt, ...rest } = user;
  return { ...rest, username: user.name, avatarUrl: avatarUrl(user.id, avatarUpdatedAt) };
}

/**
 * Checks stored session state each time so expiry and logout take effect immediately.
 * @param request - Request carrying the session cookie.
 * @returns The authenticated account, including its private email; reads only.
 * @throws {ApiError} 401 for missing/revoked/expired sessions; database failures propagate.
 */
export async function requireUser(request: Request): Promise<User> {
  const token = sessionToken(request);
  if (!token) throw new ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
  const result = await query<AccountRow>(`SELECT u.id, u.name, u.email, u.created_at AS "createdAt", u.avatar_updated_at AS "avatarUpdatedAt"
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.expires_at > now()`, [tokenHash(token)]);
  if (!result.rows[0]) throw new ApiError(401, "UNAUTHORIZED", "Session expired. Sign in again.");
  return accountUser(result.rows[0]);
}

/**
 * Allows anonymous public reads while preserving unexpected database failures.
 * @param request - Incoming request with an optional session cookie.
 * @returns The account or null for missing/expired sessions; reads session storage only.
 */
export async function optionalUser(request: Request): Promise<User | null> {
  try {
    return await requireUser(request);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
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
async function incrementLimit(key: string, maximum: number) {
  const result = await query<{ attempts: number; retryAfter: number }>(`
    INSERT INTO auth_rate_limits (key, attempts, reset_at) VALUES ($1, 1, now() + interval '15 minutes')
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN auth_rate_limits.reset_at <= now() THEN 1 ELSE auth_rate_limits.attempts + 1 END,
      reset_at = CASE WHEN auth_rate_limits.reset_at <= now() THEN now() + interval '15 minutes' ELSE auth_rate_limits.reset_at END
    RETURNING attempts, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - now()))))::int AS "retryAfter"
  `, [key]);
  if (result.rows[0].attempts > maximum) {
    throw new ApiError(429, "RATE_LIMITED", "Too many attempts. Try again later.", { "Retry-After": String(result.rows[0].retryAfter) });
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
async function throttle(email: string, action: string, request: Request) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) throw new Error("RATE_LIMIT_SECRET must contain at least 32 characters.");
  const forwarded = request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const candidate = forwarded || realIp || "unknown";
  const ip = isIP(candidate) ? candidate : "unknown";
  const ipFingerprint = createHmac("sha256", secret).update(ip).digest("hex");

  // Apply the IP bucket first so rotating email addresses cannot bypass the broad limit.
  await incrementLimit(`auth-ip:${ipFingerprint}`, 100);
  await incrementLimit(`${action}:${tokenHash(email)}`, 10);
}

/**
 * Creates an account and its first session atomically to avoid half-completed registrations.
 * @param value - Untrusted registration body.
 * @param request - Incoming request supplying the client IP for throttling.
 * @returns Safe account fields and a raw token for the route's cookie; persists account/session rows.
 * @throws {ApiError} Invalid input, throttling, or duplicate email; crypto/database failures propagate.
 */
export async function register(value: unknown, request: Request) {
  const input = credentials(value, true);
  await throttle(input.email, "register", request);
  const passwordHash = await hashPassword(input.password);
  const token = randomBytes(32).toString("hex");
  try {
    /**
     * Keeps account creation and the first login session in the same transaction.
     * @param client - Connection owned by the transaction helper.
     * @returns The inserted account; SQL failures reject and trigger rollback of both inserts.
     */
    const user = await transaction(async client => {
      const result = await client.query<AccountRow>(`INSERT INTO users (id, name, email, password_hash)
        VALUES ($1, $2, $3, $4) RETURNING id, name, email, created_at AS "createdAt"`,
      [randomUUID(), input.name, input.email, passwordHash]);
      await client.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '7 days')", [tokenHash(token), result.rows[0].id]);
      return result.rows[0];
    });
    return { user: accountUser(user), token };
  } catch (error) {
    // Other unique constraints indicate internal failures, not an email the user can correct.
    const conflict = error as { code?: string; constraint?: string } | null;
    if (conflict?.code === "23505" && conflict.constraint === "users_email_key") {
      throw new ApiError(409, "EMAIL_IN_USE", "An account with that email already exists.");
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
export async function login(value: unknown, request: Request) {
  const input = credentials(value);
  await throttle(input.email, "login", request);
  const result = await query<AccountRow & { password_hash: string }>(`SELECT id, name, email, created_at AS "createdAt", avatar_updated_at AS "avatarUpdatedAt", password_hash FROM users WHERE email = $1`, [input.email]);
  const found = result.rows[0];
  const valid = await verifyPassword(input.password, found?.password_hash ?? DUMMY_HASH);
  if (!found || !valid) throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  const token = randomBytes(32).toString("hex");
  await query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '7 days')", [tokenHash(token), found.id]);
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
export async function logout(request: Request): Promise<Response> {
  const token = sessionToken(request);
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash(token)]);
  return new Response(null, { status: 204, headers: { "Set-Cookie": sessionCookie("", 0) } });
}
