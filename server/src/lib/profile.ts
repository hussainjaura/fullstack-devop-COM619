/**
 * @module profile
 * the signed in user's own profile, editing their name, email and bio plus their profile picture:
 */
import { query } from "./db";
import { ApiError } from "./errors";
import { verifyPassword } from "./password";
import type { ProfileInput } from "./validation";
import { incrementLimit } from "./rate-limit";
import sharp from "sharp";

// pictures over this get rejected, the client resizes them so real ones are way smaller:
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

type ProfileRow = { id: string; name: string; email: string; bio: string; createdAt: Date; avatarUpdatedAt: Date | null };

// never select the avatar bytes here, only when the picture itself is asked for:
const profileColumns = `id, name, email, bio, created_at AS "createdAt", avatar_updated_at AS "avatarUpdatedAt"`;

/**
 * the ?v= on the url changes when a new picture is uploaded so the browser doesnt show the old one:
 * @param id - user id:
 * @param updatedAt - when the picture was last changed, null if there isnt one:
 * @returns the url for an img tag or null:
 */
export function avatarUrl(id: string, updatedAt: Date | null | undefined) {
  return updatedAt ? `/api/users/${id}/avatar?v=${updatedAt.getTime()}` : null;
}

/**
 * @param row - users row without the picture:
 * @returns the profile the client gets:
 */
function toProfile(row: ProfileRow) {
  const { avatarUpdatedAt, ...rest } = row;
  return { ...rest, username: row.name, avatarUrl: avatarUrl(row.id, avatarUpdatedAt) };
}

/**
 * @param userId - from the session:
 * @returns the full profile including bio and picture url:
 */
export async function getProfile(userId: string) {
  const result = await query<ProfileRow>(`SELECT ${profileColumns} FROM users WHERE id = $1`, [userId]);
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Account not found.");
  return toProfile(result.rows[0]);
}

/**
 * @param userId - from the session so you can only ever change your own account:
 * @param input - already checked by profileInput:
 * @returns the updated profile:
 * @throws {ApiError} 400 if the email changes without the right current password, 409 if the email is taken:
 */
export async function updateProfile(userId: string, input: ProfileInput) {
  const current = await query<{ email: string; password_hash: string }>("SELECT email, password_hash FROM users WHERE id = $1", [userId]);
  if (!current.rows[0]) throw new ApiError(404, "NOT_FOUND", "Account not found.");
  // changing the email needs the password again so someone on a logged in laptop cant take the account:
  if (input.email !== undefined && input.email !== current.rows[0].email) {
    // Commit the attempt separately so an invalid password cannot roll it back.
    await incrementLimit(`profile-email:${userId}`, 10);
    const valid = input.currentPassword !== undefined && await verifyPassword(input.currentPassword, current.rows[0].password_hash);
    if (!valid) throw new ApiError(400, "INVALID_PASSWORD", "Enter your current password to change your email.");
  }
  try {
    // COALESCE keeps whatever wasnt sent the same as before:
    const result = await query<ProfileRow>(`UPDATE users SET name = COALESCE($2, name), email = COALESCE($3, email), bio = COALESCE($4, bio)
      WHERE id = $1 AND ($5::text IS NULL OR (email = $5 AND password_hash = $6))
      RETURNING ${profileColumns}`, [userId, input.name ?? null, input.email ?? null, input.bio ?? null,
      input.email === undefined ? null : current.rows[0].email, current.rows[0].password_hash]);
    if (!result.rows[0]) throw new ApiError(409, "PROFILE_CHANGED", "Your account changed while saving. Reload your profile and try again.");
    return toProfile(result.rows[0]);
  } catch (error) {
    const conflict = error as { code?: string; constraint?: string } | null;
    if (conflict?.code === "23505" && conflict.constraint === "users_email_key") {
      throw new ApiError(409, "EMAIL_IN_USE", "An account with that email already exists.");
    }
    throw error;
  }
}

/**
 * works out the real image type from the first few bytes instead of trusting the content-type header:
 * @param bytes - the uploaded file:
 * @returns png, jpeg or webp, or null for anything else:
 */
export function imageType(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * reads the raw image body, stops early if its too big like readJson does:
 * @param request - PUT request with the image as the body:
 * @returns the bytes and the type found from them:
 * @throws {ApiError} 413 too big, 415 not a png/jpeg/webp, 400 empty:
 */
export async function readAvatar(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_AVATAR_BYTES) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Profile pictures must be 2 MB or smaller.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "MISSING_IMAGE", "Choose a picture to upload.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_AVATAR_BYTES) {
        await reader.cancel();
        throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Profile pictures must be 2 MB or smaller.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = Buffer.concat(chunks);
  if (!bytes.length) throw new ApiError(400, "MISSING_IMAGE", "Choose a picture to upload.");
  const type = imageType(bytes);
  if (!type) throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Use a PNG, JPEG or WebP picture.");
  try {
    const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: "warning" });
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height || metadata.width > 8192 || metadata.height > 8192 || (metadata.pages ?? 1) > 1) {
      throw new Error("Unsupported dimensions or animation");
    }
    // toBuffer forces a full decode; metadata alone accepts truncated images.
    // Re-encoding removes metadata and prevents arbitrary trailing bytes being stored.
    const normalized = await image.rotate().resize(256, 256, { fit: "cover" }).webp({ quality: 85 }).toBuffer();
    return { bytes: normalized, type: "image/webp" as const };
  } catch {
    throw new ApiError(415, "INVALID_IMAGE", "Use a complete, still PNG, JPEG or WebP image up to 16 million pixels and 8192 pixels per side.");
  }
}

/**
 * @param userId - from the session:
 * @param request - the upload:
 * @returns the profile with the new picture url:
 */
export async function saveAvatar(userId: string, request: Request) {
  const { bytes, type } = await readAvatar(request);
  const result = await query<ProfileRow>(`UPDATE users SET avatar = $2, avatar_type = $3, avatar_updated_at = now()
    WHERE id = $1 RETURNING ${profileColumns}`, [userId, bytes, type]);
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Account not found.");
  return toProfile(result.rows[0]);
}

/**
 * takes the picture off so the letter avatar shows again:
 * @param userId - from the session:
 */
export async function removeAvatar(userId: string) {
  await query("UPDATE users SET avatar = NULL, avatar_type = NULL, avatar_updated_at = NULL WHERE id = $1", [userId]);
}

/**
 * pictures are public so they can show next to comments later:
 * @param userId - whose picture:
 * @returns the bytes and type, 404 if they havent uploaded one:
 */
export async function getAvatar(userId: string) {
  const result = await query<{ avatar: Buffer; type: string }>("SELECT avatar, avatar_type AS type FROM users WHERE id = $1 AND avatar IS NOT NULL", [userId]);
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "No profile picture.");
  return result.rows[0];
}
