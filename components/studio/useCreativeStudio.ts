"use client";
import { useState, useSyncExternalStore } from "react";
import { creativeDraftSchema, type CreativeForm } from "@/lib/creative/brief";
import { newStudioWork, type StudioWork } from "@/lib/creative/works";
import { morningSketchWork } from "./morningSketch";
import { useStudioWorks } from "./useStudioWorks";

/** The image prompt box's bounds; the server holds the same ones. */
export const IMAGE_PROMPT = { min: 10, max: 1000 } as const;

interface Brief {
  feeling: string;
  form: CreativeForm;
  style: string;
}

/** The error text an API answer carries, in either of the shapes the routes use. */
function messageOf(result: unknown, fallback: string): string {
  const r = result as { error?: unknown } | null;
  if (typeof r?.error === "string" && r.error && !/^[a-z_]+$/.test(r.error)) return r.error;
  if (r?.error === "rate_limited")
    return "That is a lot of works in an hour. Try again a little later.";
  return fallback;
}

export function useCreativeStudio() {
  // False while the server renders, true once the page runs in the browser.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const { works, signedIn, add, update, remove } = useStudioWorks();
  const [feeling, setFeeling] = useState("");
  const [form, setForm] = useState<CreativeForm>("music");
  const [style, setStyle] = useState("");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [revision, setRevision] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [promptEdit, setPromptEdit] = useState<{ id: string; text: string } | null>(null);

  // Explicitly opened, else the newest: a reload lands on the last work.
  const current = works.find((w) => w.id === currentId) ?? works[0] ?? null;

  // The image prompt is the person's edit of this work's prompt, or else the
  // work's own text: opening another work starts from that work's prompt.
  const imagePrompt =
    promptEdit && promptEdit.id === current?.id
      ? promptEdit.text
      : current?.form === "image"
        ? current.draft.text.slice(0, IMAGE_PROMPT.max)
        : "";
  const setImagePrompt = (text: string) => current && setPromptEdit({ id: current.id, text });

  async function request(brief: Brief, parent?: StudioWork, note = "") {
    if (busy) return;
    setBusy(true);
    setError("");
    setNeedsLogin(false);
    try {
      const response = await fetch("/api/creative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...brief,
          revision: note,
          previous: parent ? parent.draft.text : "",
          previousScore: parent?.form === "music" ? parent.draft.score : undefined,
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      const data = (result as { data?: unknown } | null)?.data;
      if (!response.ok || !data) {
        // No free model configured, or the person must use their own key.
        setNeedsLogin(response.status === 401 || response.status === 503);
        throw new Error(messageOf(result, "Could not create this work. Try again."));
      }
      const work = newStudioWork({
        ...brief,
        draft: creativeDraftSchema.parse(data),
        source: parent ? "Revision" : "AI-assisted draft",
        ...(parent ? { parentId: parent.id, note } : {}),
      });
      add(work);
      setCurrentId(work.id);
      setRevision("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not create a draft. Your brief is still here.",
      );
    } finally {
      setBusy(false);
    }
  }

  /** A new work from the brief on the left. */
  const create = () => request({ feeling, form, style });

  /** The shown work, changed by the note. Its own brief, whatever the form says now. */
  function revise() {
    if (current && revision.trim()) {
      void request(
        { feeling: current.feeling, form: current.form, style: current.style },
        current,
        revision.trim(),
      );
    }
  }

  /** The same feeling in another form, in one tap. */
  function reinterpret(next: CreativeForm) {
    if (!current) return;
    setForm(next);
    void request({ feeling: current.feeling, form: next, style: current.style });
  }

  /** Open a kept work, and put its brief back on the left. */
  function open(id: string) {
    const work = works.find((w) => w.id === id);
    if (!work) return;
    setCurrentId(id);
    setFeeling(work.feeling);
    setForm(work.form);
    setStyle(work.style);
    setRevision("");
    setError("");
  }

  async function generateImage() {
    if (!current || busy) return;
    setBusy(true);
    setError("");
    setNeedsLogin(false);
    try {
      const response = await fetch("/api/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: imagePrompt }),
      });
      const result: unknown = await response.json().catch(() => null);
      const url = (result as { url?: unknown } | null)?.url;
      if (!response.ok || typeof url !== "string") {
        setNeedsLogin(response.status === 401);
        throw new Error(
          response.status === 401
            ? "Sign in to generate images with your own key."
            : messageOf(result, "Could not generate the image."),
        );
      }
      update(current.id, { image: url });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate an image.");
    } finally {
      setBusy(false);
    }
  }

  function audition() {
    const sketch = morningSketchWork();
    setFeeling(sketch.feeling);
    setForm(sketch.form);
    setStyle(sketch.style);
    setError("");
    add(sketch);
    setCurrentId(sketch.id);
  }

  function removeWork(id: string) {
    remove(id);
    if (id === current?.id) setCurrentId(null);
  }

  return {
    ready,
    signedIn,
    feeling,
    setFeeling,
    form,
    setForm,
    style,
    setStyle,
    works,
    current,
    revision,
    setRevision,
    busy,
    error,
    needsLogin,
    imagePrompt,
    setImagePrompt,
    create,
    revise,
    reinterpret,
    open,
    removeWork,
    generateImage,
    audition,
  };
}

export type CreativeStudioState = ReturnType<typeof useCreativeStudio>;
