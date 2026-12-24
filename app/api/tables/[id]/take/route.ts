import { ChainExhaustedError, transcribe } from "@bitbaum/ai-kit";
import { after } from "next/server";
import { z } from "zod";
import { limits, tooMany } from "@/lib/limits";
import { addressKey, askerAt, blocked, refuse } from "@/lib/tables/http";
import { TAKE_MAX_BYTES, TAKE_MAX_CHARS, TAKE_MIN_WORDS } from "@/lib/tables/rules";
import { runCut } from "@/lib/tables/run";
import { isTakeWav } from "@/lib/tables/sound";
import { claimCut, confirmTake, keepTake, seatFor } from "@/lib/tables/store";
import { align, silent, tokens } from "@/lib/tables/words";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

/**
 * A recording in, its words out, to be read before anybody else gets them.
 * The language is not hinted: people at one table may speak different ones.
 */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const seat = await seatFor(id, await askerAt(id));
  if (!seat) return refuse("no_seat", 403);
  if (Number(request.headers.get("content-length") ?? 0) > TAKE_MAX_BYTES + 4_096) {
    return refuse("too_long", 413);
  }
  const limited = limits.takes.check(`takes:${addressKey(request)}`);
  if (!limited.allowed) return tooMany(limited);
  const audio = (await request.formData().catch(() => null))?.get("audio");
  if (!(audio instanceof Blob)) return refuse("bad_request", 400);
  if (audio.size > TAKE_MAX_BYTES) return refuse("too_long", 413);
  const wav = Buffer.from(await audio.arrayBuffer());
  if (!isTakeWav(wav)) return refuse("bad_request", 400);
  try {
    const { text, words } = await transcribe({
      audio: new Blob([new Uint8Array(wav)], { type: "audio/wav" }),
      filename: "take.wav",
      env: process.env,
      words: true,
      feature: "tables-take",
      signal: request.signal,
    });
    if (tokens(text).length < TAKE_MIN_WORDS) return refuse("silence", 422);
    const heard = words ? align(text, words) : silent(text);
    if (!(await keepTake(id, seat.number, wav, heard))) return refuse("started", 409);
    return Response.json({ text });
  } catch (error) {
    if (error instanceof ChainExhaustedError) return refuse("busy", 503);
    throw error;
  }
}

const Confirm = z.object({
  text: z.string().trim().min(1).max(TAKE_MAX_CHARS),
  typed: z.boolean().default(false),
});

/** "Yes, that is what I said." The last person's yes starts the cutting. */
export async function PUT(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const seat = await seatFor(id, await askerAt(id));
  if (!seat) return refuse("no_seat", 403);
  const parsed = Confirm.safeParse(await request.json().catch(() => null));
  if (!parsed.success || tokens(parsed.data.text).length < TAKE_MIN_WORDS) {
    return refuse("too_short", 400);
  }
  if (!(await confirmTake(id, seat, parsed.data.text, parsed.data.typed))) {
    return refuse("started", 409);
  }
  const job = await claimCut(id, true);
  if (job) after(() => runCut(job));
  return Response.json({ ok: true });
}
