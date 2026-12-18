import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { STUDIO_WORKS_LIMIT, studioWorkSchema, type StudioWork } from "@/lib/creative/works";

/**
 * A signed-in person's works on the server, so they follow them to every
 * device. Same limit as a device keeps; the oldest drop off first. A stored
 * row that no longer reads as a work is left out rather than shown broken.
 */
export async function listWorks(userId: string): Promise<StudioWork[]> {
  const rows = await getDb()
    .select({ work: schema.studioWork.work })
    .from(schema.studioWork)
    .where(eq(schema.studioWork.userId, userId))
    .orderBy(desc(schema.studioWork.createdAt))
    .limit(STUDIO_WORKS_LIMIT);
  return rows.flatMap((r) => {
    const parsed = studioWorkSchema.safeParse(r.work);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Insert or replace one work (an image added later replaces the row). */
export async function saveWork(userId: string, work: StudioWork): Promise<void> {
  const createdAt = new Date(work.createdAt);
  await getDb()
    .insert(schema.studioWork)
    .values({
      userId,
      id: work.id,
      work,
      ...(Number.isNaN(createdAt.getTime()) ? {} : { createdAt }),
    })
    .onConflictDoUpdate({
      target: [schema.studioWork.userId, schema.studioWork.id],
      set: { work, updatedAt: new Date() },
    });
}

export async function deleteWork(userId: string, id: string): Promise<void> {
  await getDb()
    .delete(schema.studioWork)
    .where(and(eq(schema.studioWork.userId, userId), eq(schema.studioWork.id, id)));
}
