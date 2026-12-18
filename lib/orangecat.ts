import { CREATIVE_FORMS } from "@/lib/creative/brief";
import { studioWorkToDocument, type StudioWork } from "@/lib/creative/works";

/**
 * Everything the Studio hands to OrangeCat goes by a link the person follows,
 * signed in there as they already are. The Studio holds no OrangeCat token and
 * calls no OrangeCat API: OrangeCat shows what arrives and the person decides.
 */
const rawOrigin = process.env.NEXT_PUBLIC_ORANGECAT_URL ?? "https://orangecat.ch";
export const ORANGECAT_ORIGIN = rawOrigin.replace(/\/+$/, "");

const rawStudioOrigin = process.env.NEXT_PUBLIC_APP_URL ?? "https://studio.orangecat.ch";
export const STUDIO_ORIGIN = rawStudioOrigin.replace(/\/+$/, "");

/**
 * A link carries at most this much text. Browsers and OrangeCat's proxy take
 * far more; this keeps a long work from making a link that some mail or chat
 * app cuts. A work longer than this still arrives, shortened, with a note.
 */
export const HANDOFF_TEXT_MAX = 6000;

const fit = (text: string) =>
  text.length <= HANDOFF_TEXT_MAX ? text : `${text.slice(0, HANDOFF_TEXT_MAX)}\n\n…`;

/** OrangeCat's share composer, prefilled: the work on the person's wall. */
export function shareToOrangeCatUrl(work: StudioWork): string {
  const snippet = work.draft.text.trim().slice(0, 280);
  const params = new URLSearchParams({
    url: STUDIO_ORIGIN,
    title: work.draft.title,
    text: snippet ? `${work.draft.title}\n\n${snippet}` : work.draft.title,
  });
  return `${ORANGECAT_ORIGIN}/share?${params.toString()}`;
}

/** OrangeCat's Cat, prefilled to publish or sell this work. */
export function publishWithCatUrl(work: StudioWork): string {
  const formLabel = CREATIVE_FORMS[work.form].label.toLowerCase();
  const prompt = `Help me publish or sell my Studio ${formLabel} titled "${work.draft.title}" on OrangeCat.`;
  return `${ORANGECAT_ORIGIN}/dashboard/cat?prompt=${encodeURIComponent(prompt)}`;
}

/** OrangeCat's article editor, opened on this work. */
export function articleUrl(work: StudioWork): string {
  const params = new URLSearchParams({
    title: work.draft.title,
    body: fit(work.draft.text),
    source: "studio",
  });
  if (work.image) params.set("cover", work.image);
  return `${ORANGECAT_ORIGIN}/articles/new?${params.toString()}`;
}

/**
 * OrangeCat's "save to My things" page: it shows the work and saves it as a
 * document when the person confirms. The document is what OrangeCat's Studio
 * wrote (studioWorkToDocument), so the Cat reads it the same way.
 */
export function saveToThingsUrl(work: StudioWork): string {
  const doc = studioWorkToDocument(work);
  const params = new URLSearchParams({
    title: doc.title,
    content: fit(doc.content),
    tags: doc.tags.join(","),
    source: "studio",
  });
  return `${ORANGECAT_ORIGIN}/dashboard/things/save?${params.toString()}`;
}
