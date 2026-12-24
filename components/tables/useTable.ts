"use client";

import { useCallback, useEffect, useState } from "react";
import { call } from "@/lib/call";
import type { TableView } from "@/lib/tables/store";

const WAITING_MS = 4_000;
const CUTTING_MS = 2_000;

/** The table as the server says it is, asked again while there is something to wait for. */
export function useTable(first: TableView) {
  const [table, setTable] = useState(first);
  const [gone, setGone] = useState(false);
  const { id, status } = table;
  const refresh = useCallback(async () => {
    const response = await call(`/api/tables/${id}`).catch((error: { reason?: string }) => {
      if (error.reason === "gone") setGone(true);
      return null;
    });
    if (response) setTable((await response.json()) as TableView);
  }, [id]);

  useEffect(() => {
    // Finished tables still change: a favourite, or a voice taken back.
    const wait = status === "cutting" ? CUTTING_MS : status === "open" ? WAITING_MS : 15_000;
    const tick = () => document.visibilityState === "visible" && void refresh();
    const timer = setInterval(tick, wait);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [status, refresh]);

  return { table, gone, refresh };
}
