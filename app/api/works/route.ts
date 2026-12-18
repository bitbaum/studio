import { z } from "zod";
import { requireUser } from "@/lib/auth/require";
import { deleteWork, listWorks, saveWork } from "@/lib/creative/store";
import { studioWorkSchema } from "@/lib/creative/works";
import { limits, tooMany } from "@/lib/limits";

/**
 * A signed-in person's works: GET the list, PUT one (create or replace),
 * DELETE one by id. Signed out, the Studio keeps works on the device only and
 * never calls this.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { user, response } = await requireUser(request);
  if (response) return response;
  return Response.json(
    { works: await listWorks(user.id) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(request: Request) {
  const { user, response } = await requireUser(request);
  if (response) return response;
  const limited = limits.works.check(`works:${user.id}`);
  if (!limited.allowed) return tooMany(limited);
  const parsed = studioWorkSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
  await saveWork(user.id, parsed.data);
  return Response.json({ ok: true });
}

const Del = z.object({ id: z.string().min(1).max(64) });

export async function DELETE(request: Request) {
  const { user, response } = await requireUser(request);
  if (response) return response;
  const parsed = Del.safeParse({ id: new URL(request.url).searchParams.get("id") });
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
  await deleteWork(user.id, parsed.data.id);
  return Response.json({ ok: true });
}
