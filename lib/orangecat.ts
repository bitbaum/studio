import { CREATIVE_FORMS } from "@/lib/creative/brief";
import type { StudioWork } from "@/lib/creative/works";

const rawOrigin = process.env.NEXT_PUBLIC_ORANGECAT_URL ?? "https://orangecat.ch";
export const ORANGECAT_ORIGIN = rawOrigin.replace(/\/+$/, "");

const rawStudioOrigin = process.env.NEXT_PUBLIC_APP_URL ?? "https://studio.orangecat.ch";
export const STUDIO_ORIGIN = rawStudioOrigin.replace(/\/+$/, "");

/** Open OrangeCat's /share composer prefilled with this Studio work. */
export function buildShareToOrangeCatUrl(work: StudioWork): string {
  const snippet = work.draft.text.trim().slice(0, 260);
  const params = new URLSearchParams({
    url: STUDIO_ORIGIN,
    title: work.draft.title,
    text: snippet ? `${work.draft.title}\n\n${snippet}` : work.draft.title,
  });
  return `${ORANGECAT_ORIGIN}/share?${params.toString()}`;
}

/** Open OrangeCat's Cat chat prefilled to turn this work into an Offer or Project. */
export function buildPublishWithCatUrl(work: StudioWork): string {
  const formLabel = CREATIVE_FORMS[work.form].label.toLowerCase();
  const prompt = `Help me publish or sell my Studio ${formLabel} titled "${work.draft.title}" on OrangeCat.`;
  return `${ORANGECAT_ORIGIN}/dashboard/cat?prompt=${encodeURIComponent(prompt)}`;
}
