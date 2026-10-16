/**
 * @module api/auth/login
 * Login HTTP boundary; uses auth.ts for credential verification and session persistence.
 */
import { login, withSession } from "@/lib/auth";
import { endpoint, json, readJson } from "@/lib/http";

export const runtime = "nodejs";
/**
 * Keeps the raw session token out of the account JSON response.
 * @param request - JSON email/password request.
 * @returns 200 with account data and Set-Cookie after session creation; failures become error responses.
 */
export const POST = endpoint(async (request: Request) => {
  const { user, token } = await login(await readJson(request), request);
  return withSession(json({ data: user }), token);
});
