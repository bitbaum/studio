"use client";

import { canRecordVoice, useVoiceRecording } from "@bitbaum/chatkit/messenger";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { button, buttonQuiet, errorText, link } from "@/components/ui";
import { call } from "@/lib/call";
import { TAKE_MAX_CHARS, TAKE_MAX_MS } from "@/lib/tables/rules";
import type { TableView } from "@/lib/tables/store";
import { Dictate } from "@/components/Dictate";
import { toWav } from "./toWav";
import { useTask } from "./useTask";

/** Say it, read what was heard, say yes. Or write it, for whoever cannot talk right now. */
export function Speak({ table, done }: { table: TableView; done: () => Promise<void> }) {
  const t = useTranslations("Tables");
  const problem = useTranslations("Problems");
  // A reload between speaking and saying yes comes back to the words.
  const [text, setText] = useState(table.you?.said ?? table.you?.heard ?? null);
  const [typed, setTyped] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const { busy, failed, run } = useTask();
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const take = useCallback(
    (file: Blob) =>
      run(async () => {
        const wav = await toWav(file);
        const form = new FormData();
        form.set("audio", wav, "take.wav");
        const response = await call(`/api/tables/${table.id}/take`, "POST", form);
        setText(((await response.json()) as { text: string }).text);
        setUrl(URL.createObjectURL(wav));
        setTyped(false);
      }),
    // `run` only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table.id],
  );

  if (text === null) {
    return (
      <div className="grid justify-items-center gap-6 py-4 text-center">
        <Microphone busy={busy} onTake={take} />
        {failed && (
          <p role="alert" className={errorText}>
            {problem(failed)}
          </p>
        )}
        <p className="max-w-md text-fg-secondary">{t("speak.rule")}</p>
        <button
          className={link}
          disabled={busy}
          onClick={() => {
            setTyped(true);
            setText("");
          }}
        >
          {t("speak.write")}
        </button>
      </div>
    );
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await call(`/api/tables/${table.id}/take`, "PUT", { text, typed });
          await done();
        });
      }}
    >
      {typed ? null : <p className="mb-0 text-fg-secondary">{t("speak.check")}</p>}
      {url && <audio controls src={url} className="w-full" aria-label={t("speak.yours")} />}
      <Dictate
        ariaLabel={t("speak.words")}
        rows={6}
        value={text}
        onValueChange={setText}
        maxLength={TAKE_MAX_CHARS}
      />
      {failed && (
        <p role="alert" className={errorText}>
          {problem(failed)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button className={button} disabled={busy || !text.trim()}>
          {t("speak.yes")}
        </button>
        <button
          type="button"
          className={buttonQuiet}
          disabled={busy}
          onClick={() => {
            setText(null);
            setUrl(null);
          }}
        >
          {t(typed ? "speak.talk" : "speak.again")}
        </button>
      </div>
    </form>
  );
}

const never = () => () => undefined;

function Microphone({ busy, onTake }: { busy: boolean; onTake: (file: Blob) => Promise<void> }) {
  const t = useTranslations("Tables");
  const able = useSyncExternalStore(never, canRecordVoice, () => true);
  const voice = useVoiceRecording(TAKE_MAX_MS);
  const recording = voice.phase === "recording";
  const waiting = useRef(false);
  const { finish } = voice;

  // The minute ends by itself; the take is asked for just before it does.
  const stop = useCallback(async () => {
    if (waiting.current) return;
    waiting.current = true;
    const take = await finish();
    waiting.current = false;
    if (take) await onTake(take.file);
  }, [finish, onTake]);
  const out = voice.elapsedMs >= TAKE_MAX_MS - 400;
  useEffect(() => {
    if (recording && out) void stop();
  }, [recording, out, stop]);

  if (!able) return <p>{t("speak.cannot")}</p>;
  const left = Math.max(0, Math.ceil((TAKE_MAX_MS - voice.elapsedMs) / 1000));
  const part = recording ? voice.elapsedMs / TAKE_MAX_MS : 0;
  const circle = 2 * Math.PI * 46;
  return (
    <>
      <button
        type="button"
        className="relative grid size-40 place-items-center rounded-full bg-fg-primary text-surface-page transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:opacity-60"
        disabled={busy || voice.phase === "opening"}
        onClick={() => void (recording ? stop() : voice.start())}
        aria-label={t(recording ? "speak.stop" : "speak.start")}
      >
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray={circle}
            strokeDashoffset={circle * (1 - part)}
          />
        </svg>
        {recording ? (
          <span className="font-display text-display-3 tabular-nums">{left}</span>
        ) : (
          <svg viewBox="0 0 24 24" className="size-14" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
            </g>
          </svg>
        )}
      </button>
      <p role="status" className="text-xl">
        {t(
          busy
            ? "speak.listening"
            : recording
              ? "speak.recording"
              : voice.phase === "failed"
                ? "speak.blocked"
                : "speak.start",
        )}
      </p>
    </>
  );
}
