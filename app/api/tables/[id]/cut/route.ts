import { after } from "next/server";
import { askerAt, blocked, refuse } from "@/lib/tables/http";
import { runCut } from "@/lib/tables/run";
import { render } from "@/lib/tables/sound";
import { claimCut, loadCut, seatFor, viewTable } from "@/lib/tables/store";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

/** One cut, in the speakers' own voices. Only for the people at the table. */
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  if (!(await seatFor(id, await askerAt(id)))) return refuse("no_seat", 403);
  const found = await loadCut(id, new URL(request.url).searchParams.get("form") ?? "");
  if (!found) return refuse("gone", 404);
  return new Response(render(found.cut, found.takes), {
    headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store" },
  });
}

/**
 * The host begins with whoever has spoken. After a failed attempt anybody at
 * the table may ask again, once everybody has spoken.
 */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const view = await viewTable(id, await askerAt(id));
  if (!view?.you) return refuse("no_seat", 403);
  const job = await claimCut(id, !view.isHost);
  if (!job) return refuse("not_ready", 409);
  after(() => runCut(job));
  return Response.json({ ok: true });
}
