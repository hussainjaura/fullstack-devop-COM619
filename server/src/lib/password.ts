/**
 * @module password
 * Node crypto helpers for account passwords and session-token fingerprints; no database access.
 */
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";

// TODO: Version stored cost parameters before tuning; existing password hashes depend on this setting.
const COST = 32768;
/**
 * Uses asynchronous, memory-hard scrypt to make offline password guessing expensive.
 * @param password - Exact plaintext, including whitespace.
 * @param salt - Per-password salt from the stored record.
 * @returns A 64-byte key; no persistent side effects.
 * @throws {Error} Rejects if Node's crypto operation fails.
 */
function derive(password: string, salt: string): Promise<Buffer> {
  /**
   * Adapts Node's callback API so authentication code can await key derivation.
   * @param resolve - Receives the derived key on success.
   * @param reject - Receives a crypto failure; neither callback writes persistent data.
   * @returns Nothing; settles the enclosing promise when the crypto callback finishes.
   */
  return new Promise((resolve, reject) => {
    /**
     * Propagates crypto failures instead of treating an internal error as a wrong password.
     * @param error - Node's crypto error, or null on success.
     * @param key - Derived key passed to the promise on success.
     * @returns Nothing; settles the promise through resolve or reject.
     */
    scrypt(password, salt, 64, { N: COST, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error); else resolve(key);
    });
  });
}

/**
 * Uses a fresh salt so equal passwords do not produce equal stored hashes.
 * @param password - Validated plaintext password.
 * @returns A scrypt:salt:hash record; does not store it.
 * @throws {Error} Randomness or key-derivation failures propagate.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return `scrypt:${salt}:${(await derive(password, salt)).toString("hex")}`;
}

/**
 * Validates hash format before a key comparison without content-dependent early exits.
 * @param password - Supplied plaintext password.
 * @param encoded - Stored scrypt:salt:hash record.
 * @returns False for malformed records/mismatches, otherwise true; no writes.
 * @throws {Error} Crypto failures propagate.
 */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, salt, hash, extra] = encoded.split(":");
  if (algorithm !== "scrypt" || !/^[a-f0-9]{32}$/.test(salt ?? "") || !/^[a-f0-9]{128}$/.test(hash ?? "") || extra !== undefined) return false;
  return timingSafeEqual(await derive(password, salt), Buffer.from(hash, "hex"));
}

/**
 * Fingerprints random session tokens so stored values cannot directly authenticate as cookies.
 * @param token - Raw token; also reused for normalized email rate-limit keys.
 * @returns A deterministic SHA-256 hex digest with no side effects.
 */
export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
