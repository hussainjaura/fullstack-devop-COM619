/**
 * @module api/auth/register
 * Registration HTTP boundary; delegates account rules to auth.ts and delivers the session as a cookie.
 */
import { register, withSession } from "@/lib/auth";
import { endpoint, json, readJson } from "@/lib/http";

export const runtime = "nodejs";
/**
 * Signs new accounts in immediately after atomic account/session creation.
 * @param request - JSON registration request.
 * @returns 201 with account data and Set-Cookie; validation/auth/database failures become error responses.
 */
export const POST = endpoint(async (request: Request) => {
  const { user, token } = await register(await readJson(request), request);
  return withSession(json({ data: user }, 201), token);
});
