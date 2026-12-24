import { cookies } from "next/headers";
import { clientIp } from "limitkit";
import { getSession } from "@/lib/auth/session";
import { isDatabaseConfigured } from "@/lib/db/client";
import { isTableId, type Asker } from "./store";

const cookieName = (id: string) => `seat_${id}`;
const YEAR_S = 365 * 86_400;

export const refuse = (error: string, status: number) =>
  Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export const addressKey = (request: Request): string => `ip:${clientIp(request.headers)}`;

/** Read on a page, where there is no Request to pass. */
export async function askerAt(id: string): Promise<Asker> {
  const [session, jar] = await Promise.all([getSession().catch(() => null), cookies()]);
  const key = isTableId(id) ? jar.get(cookieName(id))?.value : undefined;
  return { userId: session?.user.id ?? null, key: key ?? null };
}

export async function keepSeat(id: string, key: string): Promise<void> {
  (await cookies()).set(cookieName(id), key, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR_S,
  });
}

export async function dropSeat(id: string): Promise<void> {
  (await cookies()).delete(cookieName(id));
}

/**
 * Before anything that changes a table. A guest is known by a cookie, so a
 * form on somebody else's site must not be able to act with it.
 */
export function blocked(request: Request, id?: string): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return refuse("forbidden", 403);
  if (!isDatabaseConfigured()) return refuse("not_configured", 503);
  if (id !== undefined && !isTableId(id)) return refuse("gone", 404);
  return null;
}
