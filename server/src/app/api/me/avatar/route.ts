/** upload or remove your own profile picture, the body is the image itself not json: */
import { requireUser } from "@/lib/auth";
import { endpoint, json } from "@/lib/http";
import { removeAvatar, saveAvatar } from "@/lib/profile";

export const runtime = "nodejs";

/** replaces your picture, gives back the profile with the new avatarUrl: */
export const PUT = endpoint(async (request: Request) => {
  const user = await requireUser(request);
  return json({ data: await saveAvatar(user.id, request) });
});

/** removes your picture: */
export const DELETE = endpoint(async (request: Request) => {
  const user = await requireUser(request);
  await removeAvatar(user.id);
  return new Response(null, { status: 204 });
});
