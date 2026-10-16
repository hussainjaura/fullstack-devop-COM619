/**
 * @module api/auth/logout
 * Logout HTTP boundary; shared origin checks protect the cookie-authenticated session mutation.
 */
import { logout } from "@/lib/auth";
import { endpoint } from "@/lib/http";

export const runtime = "nodejs";
/**
 * Allows logout retries even when no valid session remains.
 * @param request - Request carrying an optional session cookie.
 * @returns 204 after revocation and cookie expiry; origin/database failures become error responses.
 */
export const POST = endpoint(async (request: Request) => logout(request));
