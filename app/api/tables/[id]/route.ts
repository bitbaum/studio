import { requireUser } from "@/lib/auth/require";
import { askerAt, blocked, refuse } from "@/lib/tables/http";
import { closeTable, viewTable } from "@/lib/tables/store";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

/** The table as whoever asks may see it. The page asks again while it waits. */
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const view = await viewTable(id, await askerAt(id));
  return view ? Response.json(view) : refuse("gone", 404);
}

/** The host deletes the table: every recording, every word and the piece. */
export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  const stop = blocked(request, id);
  if (stop) return stop;
  const { user, response } = await requireUser(request);
  if (response) return response;
  return (await closeTable(id, user.id)) ? Response.json({ ok: true }) : refuse("gone", 404);
}
