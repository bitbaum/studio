import { z } from "zod";
import { requireUser } from "@/lib/auth/require";
import { drawAndStore, IMAGE_PROMPT_LIMITS, imageRouteFor } from "@/lib/creative/image";
import { limits, tooMany } from "@/lib/limits";
import { loadOwnModel, readOwnModel } from "@/lib/own-model";
import { SITE } from "@/lib/site";
import { refuse } from "@/lib/tables/http";

/**
 * GET: can this person draw (an own key from a vendor that makes images)?
 * POST: draw the prompt with that key, keep the image, answer its address.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { user, response } = await requireUser(request);
  if (response) return response;
  const saved = await readOwnModel(user.id).catch(() => null);
  const capable = Boolean(saved && imageRouteFor(saved.vendor));
  return Response.json({ canGenerate: capable, provider: capable ? saved!.vendor : null });
}

const Body = z.object({
  // Too short is a real problem (say so); too long is fitted, never refused.
  prompt: z
    .string()
    .trim()
    .min(IMAGE_PROMPT_LIMITS.min)
    .transform((p) => p.slice(0, IMAGE_PROMPT_LIMITS.max)),
});

export async function POST(request: Request) {
  const { user, response } = await requireUser(request);
  if (response) return response;
  const limited = limits.images.check(`images:${user.id}`);
  if (!limited.allowed) return tooMany(limited);
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse("too_short", 400);
  const own = await loadOwnModel(user.id).catch(() => null);
  const result = await drawAndStore(user.id, own, parsed.data.prompt);
  if (!result.ok) {
    return result.code === "NO_IMAGE_KEY"
      ? refuse("no_image_key", 400)
      : refuse("image_failed", 502);
  }
  return Response.json({ url: `${SITE.url}/api/images/${result.id}` });
}
