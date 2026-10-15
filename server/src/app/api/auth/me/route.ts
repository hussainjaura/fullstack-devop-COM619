/**
 * @module api/auth/me
 * Private account endpoint; authenticates through persisted sessions before exposing account details.
 */
import { requireUser } from "@/lib/auth";
import { endpoint, json } from "@/lib/http";

export const runtime = "nodejs";
/**
 * Uses the cookie identity rather than a caller-supplied user ID.
 * @param request - Request with the session cookie.
 * @returns 200 with the current account; missing/expired sessions yield 401 and database errors yield 500.
 */
export const GET = endpoint(async (request: Request) => json({ data: await requireUser(request) }));
