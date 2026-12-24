import { z } from "zod";
import { locales } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/require";
import { limits, tooMany } from "@/lib/limits";
import { blocked, keepSeat, refuse } from "@/lib/tables/http";
import { MAX_SEATS, MIN_SEATS, NAME_MAX, QUESTION_MAX, QUESTIONS, TONES } from "@/lib/tables/rules";
import { openTable } from "@/lib/tables/store";

export const dynamic = "force-dynamic";

const Open = z
  .object({
    name: z.string().trim().min(1).max(NAME_MAX),
    questionKey: z.enum(QUESTIONS).nullable(),
    question: z.string().trim().min(3).max(QUESTION_MAX).nullable(),
    tone: z.enum(TONES),
    seats: z.number().int().min(MIN_SEATS).max(MAX_SEATS),
    locale: z.enum(locales),
    adult: z.boolean().default(false),
  })
  .refine((v) => (v.questionKey === null) !== (v.question === null));

/** Open a table. The host has an account, so there is somebody who can close it. */
export async function POST(request: Request) {
  const stop = blocked(request);
  if (stop) return stop;
  const { user, response } = await requireUser(request);
  if (response) return response;
  const parsed = Open.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse("bad_request", 400);
  const { adult, ...input } = parsed.data;
  if (input.tone === "raw" && !adult) return refuse("adults_only", 403);
  const limited = limits.tables.check(`tables:${user.id}`);
  if (!limited.allowed) return tooMany(limited);
  const opened = await openTable({ hostUserId: user.id, ...input });
  if (opened === "full") return refuse("too_many_tables", 409);
  await keepSeat(opened.id, opened.key);
  return Response.json({ id: opened.id });
}
