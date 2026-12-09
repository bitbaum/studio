"use client";

import { useEffect, useMemo, useState } from "react";
import { button, buttonQuiet, card, errorText, input, label, notice } from "@/components/ui";
import { CREATIVE_FORMS, type CreativeDraft, type CreativeForm } from "@/lib/creative/brief";
import { renderMusicWav } from "@/lib/creative/music";
import {
  addStudioWork,
  readStoredStudioWorks,
  studioFileName,
  studioWorkToMarkdown,
  type StudioWork,
} from "@/lib/creative/works";
import { buildPublishWithCatUrl, buildShareToOrangeCatUrl } from "@/lib/orangecat";

const STORAGE_KEY = "bitbaum:studio:works";
const EXAMPLE =
  "Standing on a quiet station platform before sunrise, coffee warm in both hands, watching the first train light up the fog.";

export function StudioApp() {
  const [feeling, setFeeling] = useState("");
  const [form, setForm] = useState<CreativeForm>("poem");
  const [style, setStyle] = useState("");
  const [works, setWorks] = useState<StudioWork[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [revision, setRevision] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const loaded = readStoredStudioWorks(window.localStorage.getItem(STORAGE_KEY));
        setWorks(loaded);
        setCurrentId(loaded[0]?.id ?? null);
      } catch {
        // Storage unavailable
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const persist = (next: StudioWork[]) => {
    setWorks(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const current = useMemo(
    () => works.find((w) => w.id === currentId) ?? works[0] ?? null,
    [works, currentId],
  );

  const audioUrl = useMemo(() => {
    if (!current?.draft.score) return null;
    const wav = renderMusicWav(current.draft.score);
    return URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
  }, [current]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  async function runCreate(targetForm: CreativeForm, note = "") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/creative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feeling: feeling.trim() || current?.feeling || EXAMPLE,
          form: targetForm,
          style,
          revision: note,
          previous: note && current ? current.draft.text : "",
          previousScore: note && current?.draft.score ? current.draft.score : undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: CreativeDraft;
        error?: string;
      } | null;
      if (!res.ok || !json?.data) {
        setError(json?.error || "Could not generate a draft right now.");
        return;
      }
      const nextWork: StudioWork = {
        id: crypto.randomUUID(),
        feeling: feeling.trim() || current?.feeling || EXAMPLE,
        form: targetForm,
        style,
        note: note || undefined,
        parentId: note && current ? current.id : undefined,
        source: "studio",
        draft: json.data,
        createdAt: new Date().toISOString(),
      };
      const updated = addStudioWork(works, nextWork);
      persist(updated);
      setCurrentId(nextWork.id);
      setRevision("");
    } catch {
      setError("Could not reach Studio API.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-10 grid items-start gap-8 lg:grid-cols-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runCreate(form);
        }}
        className={`${card} space-y-5`}
      >
        <div>
          <label htmlFor="studio-feeling" className={label}>
            What does it feel like?
          </label>
          <textarea
            id="studio-feeling"
            rows={5}
            required
            minLength={3}
            maxLength={2000}
            value={feeling}
            onChange={(e) => setFeeling(e.target.value)}
            placeholder={EXAMPLE}
            disabled={busy}
            className={`${input} mt-2 py-3`}
          />
        </div>

        <fieldset disabled={busy}>
          <legend className={label}>Give it a form</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(Object.keys(CREATIVE_FORMS) as CreativeForm[]).map((key) => {
              const active = form === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setForm(key)}
                  className={active ? button : buttonQuiet}
                >
                  {CREATIVE_FORMS[key].label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-fg-secondary">{CREATIVE_FORMS[form].detail}.</p>
        </fieldset>

        <div>
          <label htmlFor="studio-style" className={label}>
            Style or genre <span className="font-normal text-fg-secondary">(optional)</span>
          </label>
          <input
            id="studio-style"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            maxLength={160}
            placeholder="Spare piano, dream pop, noir…"
            disabled={busy}
            className={`${input} mt-2`}
          />
        </div>

        <button
          type="submit"
          disabled={busy || feeling.trim().length < 3}
          className={`${button} w-full`}
        >
          {busy ? "Creating…" : `Create ${CREATIVE_FORMS[form].label.toLowerCase()}`}
        </button>
      </form>

      <section className="space-y-5">
        {error && (
          <div role="alert" className={`${notice} ${errorText}`}>
            {error}
          </div>
        )}

        {current ? (
          <article className={`${card} space-y-5`}>
            <div>
              <p className="text-xs uppercase tracking-wider text-fg-secondary">
                {CREATIVE_FORMS[current.form].label}
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-fg-primary">{current.draft.title}</h2>
            </div>

            <pre className="whitespace-pre-wrap font-sans text-base leading-relaxed text-fg-primary">
              {current.draft.text}
            </pre>

            {audioUrl && <audio controls src={audioUrl} className="w-full" />}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(studioWorkToMarkdown(current));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className={buttonQuiet}
              >
                {copied ? "Copied" : "Copy Markdown"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([studioWorkToMarkdown(current)], {
                    type: "text/markdown;charset=utf-8",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = studioFileName(current.draft.title);
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className={buttonQuiet}
              >
                Download .md
              </button>
              <a
                href={buildShareToOrangeCatUrl(current)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonQuiet}
              >
                Post to OrangeCat
              </a>
              <a
                href={buildPublishWithCatUrl(current)}
                target="_blank"
                rel="noopener noreferrer"
                className={button}
              >
                Publish with Cat
              </a>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (revision.trim()) void runCreate(current.form, revision.trim());
              }}
              className="flex flex-col gap-2 border-t border-subtle pt-4 sm:flex-row"
            >
              <input
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
                placeholder="Revise: slower tempo, sparser lines, warmer ending…"
                disabled={busy}
                aria-label="Revision note"
                className={`${input} flex-1`}
              />
              <button
                type="submit"
                disabled={busy || revision.trim().length < 2}
                className={buttonQuiet}
              >
                Revise
              </button>
            </form>
          </article>
        ) : (
          <div className={notice}>
            Write a feeling on the left to generate a music sketch (with live WAV audio), poem,
            lyrics, story, artwork prompt, or film treatment — then publish straight to OrangeCat.
          </div>
        )}

        {works.length > 1 && (
          <div className={`${card} space-y-3`}>
            <h3 className="text-sm font-semibold text-fg-primary">
              Recent drafts ({works.length})
            </h3>
            <ul className="space-y-1.5">
              {works.slice(0, 8).map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    onClick={() => setCurrentId(w.id)}
                    className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm transition-colors ${
                      w.id === current?.id
                        ? "bg-surface-hover font-medium text-fg-primary"
                        : "text-fg-secondary hover:bg-surface-hover"
                    }`}
                  >
                    <span className="truncate">{w.draft.title}</span>
                    <span className="ml-3 shrink-0 text-xs text-fg-secondary">
                      {CREATIVE_FORMS[w.form].label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
