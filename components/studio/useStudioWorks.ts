"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { readImportedWorks } from "@/lib/creative/import";
import {
  addStudioWork,
  readStoredStudioWorks,
  STUDIO_WORKS_LIMIT,
  type StudioWork,
} from "@/lib/creative/works";

const STORAGE_KEY = "studio:works:v1";
/** The key the 9 Dec Studio used on this origin; read once, then left alone. */
const LEGACY_STORAGE_KEY = "bitbaum:studio:works";

/** Union by id, newest first, capped. A work both sides have keeps this device's copy. */
function union(local: StudioWork[], other: StudioWork[]): StudioWork[] {
  const known = new Set(local.map((w) => w.id));
  const added = other.filter((w) => !known.has(w.id));
  if (added.length === 0) return local;
  return [...local, ...added]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, STUDIO_WORKS_LIMIT);
}

async function send(method: "PUT" | "DELETE", body: StudioWork | string) {
  try {
    await fetch(
      method === "PUT" ? "/api/works" : `/api/works?id=${encodeURIComponent(body as string)}`,
      {
        method,
        headers: method === "PUT" ? { "Content-Type": "application/json" } : undefined,
        body: method === "PUT" ? JSON.stringify(body) : undefined,
      },
    );
  } catch {
    // Offline: the device still has it, and the next visit sends it again.
  }
}

/**
 * The works, newest first. On this device they live in localStorage, so a
 * reload or a closed tab does not lose them. Signed in, they also live on the
 * server and follow the person to every device. Works brought over from
 * OrangeCat's Studio (#import=… in the address) join the list once.
 */
export function useStudioWorks() {
  const [works, setWorks] = useState<StudioWork[]>([]);
  const [loaded, setLoaded] = useState(false);
  const session = authClient.useSession();
  const userId = session.data?.user?.id ?? null;
  const synced = useRef<string | null>(null);

  // localStorage and the address exist only in the browser, after the page has
  // rendered: read them once, then hand the list to React.
  useEffect(() => {
    let local: StudioWork[] = [];
    try {
      local = readStoredStudioWorks(window.localStorage.getItem(STORAGE_KEY));
      local = union(local, readStoredStudioWorks(window.localStorage.getItem(LEGACY_STORAGE_KEY)));
    } catch {
      // Storage blocked (private mode): the works live for this visit only.
    }
    const imported = readImportedWorks(window.location.hash);
    if (imported) {
      local = union(local, imported);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    queueMicrotask(() => {
      setWorks(local);
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(works));
    } catch {
      // Full or blocked storage: keep working in memory.
    }
  }, [works, loaded]);

  // Once per person per visit: bring the server's works here, send this device's there.
  useEffect(() => {
    if (!loaded || !userId || synced.current === userId) return;
    synced.current = userId;
    const controller = new AbortController();
    fetch("/api/works", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((result: { works?: unknown } | null) => {
        const remote = readStoredStudioWorks(JSON.stringify(result?.works ?? []));
        const remoteIds = new Set(remote.map((w) => w.id));
        setWorks((list) => {
          for (const w of list) if (!remoteIds.has(w.id)) void send("PUT", w);
          return union(list, remote);
        });
      })
      .catch(() => {
        synced.current = null;
      });
    return () => controller.abort();
  }, [loaded, userId]);

  const add = useCallback(
    (work: StudioWork) => {
      setWorks((list) => addStudioWork(list, work));
      if (userId) void send("PUT", work);
    },
    [userId],
  );
  const update = useCallback(
    (id: string, patch: Partial<StudioWork>) =>
      setWorks((list) =>
        list.map((w) => {
          if (w.id !== id) return w;
          const next = { ...w, ...patch };
          if (userId) void send("PUT", next);
          return next;
        }),
      ),
    [userId],
  );
  const remove = useCallback(
    (id: string) => {
      setWorks((list) => list.filter((w) => w.id !== id));
      if (userId) void send("DELETE", id);
    },
    [userId],
  );

  return { works, loaded, signedIn: Boolean(userId), add, update, remove };
}
