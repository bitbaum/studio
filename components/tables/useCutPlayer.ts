"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "@/lib/call";

export type PlayerState = "idle" | "loading" | "playing" | "paused" | "ended" | "failed";

/**
 * One cut, fetched when somebody presses play. Fetched whole and played from
 * memory: Safari asks a server for ranges, and a page that is thrown away
 * should leave no copy in a cache.
 */
export function useCutPlayer(path: string) {
  const [state, setState] = useState<PlayerState>("idle");
  const [at, setAt] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      const element = audio.current;
      audio.current = null;
      if (!element) return;
      element.pause();
      URL.revokeObjectURL(element.src);
    },
    [],
  );

  useEffect(() => {
    if (state !== "playing") return;
    let frame = 0;
    const tick = () => {
      if (audio.current) setAt(audio.current.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state]);

  const toggle = useCallback(async () => {
    const existing = audio.current;
    if (existing?.src && !existing.paused) {
      existing.pause();
      setState("paused");
      return;
    }
    try {
      if (existing?.src) {
        await existing.play();
        setState("playing");
        return;
      }
      // Made inside the tap, so a phone still counts the sound as asked for.
      const element = new Audio();
      audio.current = element;
      setState("loading");
      element.onended = () => setState("ended");
      const url = URL.createObjectURL(await (await call(path)).blob());
      if (audio.current !== element) {
        URL.revokeObjectURL(url);
        return;
      }
      element.src = url;
      await element.play();
      setState("playing");
    } catch (error) {
      // A phone that wants a second tap, now that the sound is here.
      const waiting = error instanceof DOMException && error.name === "NotAllowedError";
      if (!waiting) audio.current = null;
      setState(waiting ? "paused" : "failed");
    }
  }, [path]);

  return { state, at, toggle: () => void toggle() };
}
