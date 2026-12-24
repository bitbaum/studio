"use client";

import { useState } from "react";
import { problemOf, type Problem } from "@/lib/call";

/** One thing asked of the server at a time: whether it is under way, and why it failed. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Problem | null>(null);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setFailed(null);
    try {
      await work();
    } catch (error) {
      setFailed(problemOf(error));
    }
    setBusy(false);
  }
  return { busy, failed, run };
}
