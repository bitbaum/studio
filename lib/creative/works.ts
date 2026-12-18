import { brand } from "@/lib/site";
import { z } from "zod";
import {
  CREATIVE_FORMS,
  creativeDraftSchema,
  type CreativeDraft,
  type CreativeForm,
} from "./brief";

const webUrl = ({ max = 2000 } = {}) =>
  z
    .string()
    .max(max)
    .refine((v) => {
      try {
        const u = new URL(v);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch {
        return false;
      }
    }, "Invalid URL");

function slugify(value: string, options?: { maxLength?: number }): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return options?.maxLength ? slug.slice(0, options.maxLength) : slug;
}

/**
 * A work in the Studio: one draft, the brief it came from, and the work it
 * revised. Every draft is kept, so a revision or another form never throws
 * the last one away, and a reload does not lose the afternoon's works.
 */
export const studioWorkSchema = z.object({
  id: z.string().min(1).max(64),
  createdAt: z.string().min(1).max(40),
  feeling: z.string().max(2000),
  style: z.string().max(160),
  form: z.enum(Object.keys(CREATIVE_FORMS) as [CreativeForm, ...CreativeForm[]]),
  draft: creativeDraftSchema,
  source: z.string().max(80),
  /** The work this one revised, when it is a revision. */
  parentId: z.string().max(64).optional(),
  /** The note the person gave for this revision. */
  note: z.string().max(1000).optional(),
  /** A generated image's public URL (Artwork only). */
  image: webUrl({ max: 2000 }).optional(),
  /** The document it was saved to in My things, once saved. */
  documentId: z.string().max(64).optional(),
});
export type StudioWork = z.infer<typeof studioWorkSchema>;

/** Kept on this device. Enough for a long session; the oldest drop off first. */
export const STUDIO_WORKS_LIMIT = 60;

export interface NewWorkInput {
  feeling: string;
  style: string;
  form: CreativeForm;
  draft: CreativeDraft;
  source: string;
  parentId?: string;
  note?: string;
}

export function newStudioWork(input: NewWorkInput, now = new Date(), id?: string): StudioWork {
  return {
    ...input,
    id: id ?? `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now.toISOString(),
  };
}

/** Newest first, capped. A work already in the list is replaced in place. */
export function addStudioWork(works: StudioWork[], work: StudioWork): StudioWork[] {
  return [work, ...works.filter((w) => w.id !== work.id)].slice(0, STUDIO_WORKS_LIMIT);
}

/**
 * Works read back from storage. Anything that no longer fits the shape (an
 * older build, a hand edit) is dropped one by one, never the whole list.
 */
export function readStoredStudioWorks(raw: string | null): StudioWork[] {
  if (!raw) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed
    .map((item) => studioWorkSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data as StudioWork)
    .slice(0, STUDIO_WORKS_LIMIT);
}

/** How many revisions deep a work is: the original is version 1. */
export function studioWorkVersion(works: StudioWork[], work: StudioWork): number {
  const byId = new Map(works.map((w) => [w.id, w]));
  let version = 1;
  let parent = work.parentId ? byId.get(work.parentId) : undefined;
  while (parent && version < STUDIO_WORKS_LIMIT) {
    version++;
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
  }
  return version;
}

/** A file name a person can read: "rain-on-hot-asphalt". */
export function studioFileName(title: string): string {
  return slugify(title, { maxLength: 60 }).replace(/-+$/, "") || "studio-work";
}

/**
 * The words in a work's file that say where it came from. The Studio writes
 * them and reads them back (saved-works.ts), so they live here, once.
 */
export const STUDIO_FILE_LABELS = {
  form: "Form",
  feeling: "Started from",
  style: "Style",
  note: "Revised with",
  image: "Image",
  score: "Score",
} as const;
export const STUDIO_FILE_RULE = "---";
const SIGNATURE = `Made in the ${brand.name}`;

/** One line per field: a brief typed over several lines stays one line. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * The work as a text file a person can open anywhere: the title, the work,
 * then where it came from. The brief travels with it, and a music sketch's
 * score too, so a saved work opens in the Studio on another device as it was.
 */
export function studioWorkToMarkdown(work: StudioWork): string {
  const L = STUDIO_FILE_LABELS;
  const lines = [`# ${work.draft.title}`, "", work.draft.text.trim(), "", STUDIO_FILE_RULE, ""];
  lines.push(`${L.form}: ${CREATIVE_FORMS[work.form].label}`);
  lines.push(`${L.feeling}: ${oneLine(work.feeling)}`);
  if (work.style.trim()) {
    lines.push(`${L.style}: ${oneLine(work.style)}`);
  }
  if (work.note?.trim()) {
    lines.push(`${L.note}: ${oneLine(work.note)}`);
  }
  if (work.image) {
    lines.push(`${L.image}: ${work.image}`);
  }
  if (work.draft.score) {
    lines.push(`${L.score}: ${JSON.stringify(work.draft.score)}`);
  }
  lines.push(`${SIGNATURE}, ${work.createdAt.slice(0, 10)}`);
  return `${lines.join("\n")}\n`;
}

/** The tag every saved Studio work carries in My things. */
export const STUDIO_DOCUMENT_TAG = "studio";

/** What a saved work becomes in My things: a document the Cat can read. */
export function studioWorkToDocument(work: StudioWork) {
  return {
    title: work.draft.title.slice(0, 200),
    content: studioWorkToMarkdown(work),
    document_type: "other" as const,
    visibility: "cat_visible" as const,
    tags: [STUDIO_DOCUMENT_TAG, work.form],
  };
}
