/** the signed in user's profile, used by the edit profile form: */
import { requireUser } from "@/lib/auth";
import { endpoint, json, readJson } from "@/lib/http";
import { getProfile, updateProfile } from "@/lib/profile";
import { profileInput } from "@/lib/validation";

export const runtime = "nodejs";

/** same as /auth/me but with the bio and picture as well: */
export const GET = endpoint(async (request: Request) => {
  const user = await requireUser(request);
  return json({ data: await getProfile(user.id) });
});

/** change your name, email or bio, only the fields sent get changed: */
export const PATCH = endpoint(async (request: Request) => {
  const user = await requireUser(request);
  const body = profileInput(await readJson(request));
  return json({ data: await updateProfile(user.id, body) });
});
