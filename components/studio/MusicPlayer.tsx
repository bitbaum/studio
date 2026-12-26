"use client";
import { useTranslations } from "next-intl";
import { useEffect, useMemo } from "react";
import type { CreativeDraft } from "@/lib/creative/brief";
import { renderMusicWav } from "@/lib/creative/music";
import { link } from "@/components/ui";

export function MusicPlayer({ draft }: { draft: CreativeDraft }) {
  const t = useTranslations("Studio.music");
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
      <p className="text-sm text-fg-secondary">{t("note", { bpm: draft.score?.bpm ?? 0 })}</p>
      {url && (
        <>
          <audio
            className="w-full"
            controls
            preload="metadata"
            src={url}
            aria-label={t("label", { title: draft.title })}
          />
          <a className={link} href={url} download="studio-sketch.wav">
            {t("download")}
          </a>
        </>
      )}
    </div>
  );
}
