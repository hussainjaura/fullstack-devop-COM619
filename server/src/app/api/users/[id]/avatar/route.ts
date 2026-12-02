/** shows someones profile picture, anyone can see it like on a normal site: */
import { endpoint } from "@/lib/http";
import { getAvatar } from "@/lib/profile";
import { uuid } from "@/lib/validation";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export const GET = endpoint(async (_request: Request, context: Context) => {
  const { id } = await context.params;
  const avatar = await getAvatar(uuid(id));
  // nosniff and the csp stop the browser treating an upload as anything other than a picture:
  return new Response(new Uint8Array(avatar.avatar), { headers: {
    "Content-Type": avatar.type,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'"
  } });
});
