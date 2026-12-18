import { generateImage, type ImageApi } from "@bitbaum/ai-kit/images";
import type { ByokConfig } from "@bitbaum/ai-kit/byok";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";

/** The prompt bounds the Studio shows beside the image box. */
export const IMAGE_PROMPT_LIMITS = { min: 10, max: 1000 } as const;

interface ImageRoute {
  api: ImageApi;
  model: string;
  baseUrl?: string;
}

/**
 * Which of a person's own keys can draw, and with what: the same vendors and
 * default models OrangeCat's Studio used (its IMAGE_PROVIDER_RUNTIME), so
 * nobody who generated images there finds their key refused here.
 */
const IMAGE_ROUTES: Partial<Record<string, ImageRoute>> = {
  openai: { api: "images", model: "gpt-image-1" },
  xai: { api: "images", model: "grok-2-image", baseUrl: "https://api.x.ai/v1" },
  openrouter: { api: "openrouter-chat", model: "google/gemini-3.1-flash-image" },
};

export const IMAGE_VENDORS = Object.keys(IMAGE_ROUTES);

export function imageRouteFor(vendor: string): ImageRoute | null {
  return IMAGE_ROUTES[vendor] ?? null;
}

export type DrawResult =
  { ok: true; id: string } | { ok: false; code: "NO_IMAGE_KEY" | "UPSTREAM"; error: string };

/** Draw with the person's own key, keep the picture, return its id. */
export async function drawAndStore(
  userId: string,
  own: ByokConfig | null,
  prompt: string,
): Promise<DrawResult> {
  const route = own ? imageRouteFor(own.vendor) : null;
  if (!own || !route) {
    return {
      ok: false,
      code: "NO_IMAGE_KEY",
      error: "Images use your own key: add an OpenAI, xAI or OpenRouter key in Account.",
    };
  }
  const result = await generateImage({
    api: route.api,
    model: route.model,
    ...(route.baseUrl ? { baseUrl: route.baseUrl } : {}),
    apiKey: own.apiKey,
    prompt,
    ownKey: true,
    timeoutMs: 120_000,
  });
  if (!result.ok) return { ok: false, code: "UPSTREAM", error: result.error };
  const id = randomUUID();
  await getDb()
    .insert(schema.studioImage)
    .values({
      id,
      userId,
      mimeType: result.image.mimeType,
      bytes: Buffer.from(result.image.bytes),
    });
  return { ok: true, id };
}

export async function readImage(id: string) {
  const [row] = await getDb()
    .select({ mimeType: schema.studioImage.mimeType, bytes: schema.studioImage.bytes })
    .from(schema.studioImage)
    .where(eq(schema.studioImage.id, id))
    .limit(1);
  return row ?? null;
}
