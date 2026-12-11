/** Shared persistent limits; increments commit even when a later operation fails. */
import { query } from "./db";
import { ApiError } from "./errors";

/**
 * Uses an atomic upsert so concurrent app instances share each 15-minute attempt window.
 * @param key - Fingerprinted account or IP bucket identifier.
 * @param maximum - Maximum accepted attempts within the window.
 * @returns Resolves without a value after recording an attempt, including successful attempts.
 * @throws {ApiError} 429 above the bucket limit; database failures propagate.
 */
export async function incrementLimit(key: string, maximum: number) {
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

