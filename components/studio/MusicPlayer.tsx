"use client";
import { useEffect, useMemo } from "react";
import type { CreativeDraft } from "@/lib/creative/brief";
import { renderMusicWav } from "@/lib/creative/music";
import { link } from "@/components/ui";

export function MusicPlayer({ draft }: { draft: CreativeDraft }) {
  // The WAV is made from the score on this device; its address lives as long
  // as this score is shown.
  const url = useMemo(
    () =>
      draft.score
        ? URL.createObjectURL(new Blob([renderMusicWav(draft.score)], { type: "audio/wav" }))
        : "",
    [draft],
  );
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return (
    <div className="mt-5 space-y-3">
      <p className="text-sm text-fg-secondary">
        Original instrumental sketch · {draft.score?.bpm} BPM · synthesized on this device · no
        vocals
      </p>
      {url && (
        <>
          <audio
            className="w-full"
            controls
            preload="metadata"
            src={url}
            aria-label={`${draft.title} instrumental sketch`}
          />
          <a className={link} href={url} download="studio-sketch.wav">
            Download WAV
          </a>
        </>
      )}
    </div>
  );
}
