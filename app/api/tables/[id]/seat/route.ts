import { z } from "zod";
import { limits, tooMany } from "@/lib/limits";
import { addressKey, askerAt, blocked, dropSeat, keepSeat, refuse } from "@/lib/tables/http";
import { FORMS, NAME_MAX } from "@/lib/tables/rules";
import { chooseCut, leave, seatFor, sit, viewTable } from "@/lib/tables/store";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const Sit = z.object({
  name: z.string().trim().min(1).max(NAME_MAX),
  adult: z.boolean().default(false),
});

/** Sit down with the link. No account: three minutes should not start with a password. */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const parsed = Sit.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse("bad_request", 400);
  const limited = limits.seats.check(`seats:${addressKey(request)}`);
  if (!limited.allowed) return tooMany(limited);
  const asker = await askerAt(id);
  const view = await viewTable(id, asker);
  if (!view) return refuse("gone", 404);
  if (view.tone === "raw" && !parsed.data.adult) return refuse("adults_only", 403);
  const seat = await sit(id, asker, parsed.data.name);
  if (seat === "gone") return refuse("gone", 404);
  if (seat === "full" || seat === "started") return refuse(seat, 409);
  if (seat !== "seated") await keepSeat(id, seat.key);
  return Response.json({ ok: true });
}

/** Which cut this person likes best. */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const seat = await seatFor(id, await askerAt(id));
  if (!seat) return refuse("no_seat", 403);
  const parsed = z
    .object({ form: z.enum(FORMS) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse("bad_request", 400);
  await chooseCut(id, seat.number, parsed.data.form);
  return Response.json({ ok: true });
}

/** Leave, and take one's voice along. */
export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const seat = await seatFor(id, await askerAt(id));
  if (!seat) return refuse("no_seat", 403);
  await leave(id, seat.number);
  await dropSeat(id);
  return Response.json({ ok: true });
}
