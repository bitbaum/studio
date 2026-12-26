"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { call, problemOf, Refused, type Problem } from "@/lib/call";
import { creativeDraftSchema, type CreativeForm } from "@/lib/creative/brief";
import { takeHandover } from "@/lib/creative/handover";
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

/** What an account, or a key of one's own in it, would solve. */
const ACCOUNT_HELPS: readonly Problem[] = ["not_configured", "no_image_key", "sign_in_required"];

export function useCreativeStudio() {
  // False while the server renders, true once the page runs in the browser.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const t = useTranslations("Studio");
  const { works, signedIn, add, update, remove } = useStudioWorks();
  const [feeling, setFeeling] = useState("");
  const [form, setForm] = useState<CreativeForm>("music");
  const [style, setStyle] = useState("");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [revision, setRevision] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  const needsLogin = error !== null && ACCOUNT_HELPS.includes(error);
  const [promptEdit, setPromptEdit] = useState<{ id: string; text: string } | null>(null);

  // Words brought from the chat. The browser's storage exists only after the
  // page has rendered.
  useEffect(() => {
    const words = takeHandover();
    if (words) queueMicrotask(() => setFeeling(words));
  }, []);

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

  /** One thing asked of the server at a time; the brief is still there if it fails. */
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (reason) {
      setError(problemOf(reason));
    } finally {
      setBusy(false);
    }
  }

  const request = (brief: Brief, parent?: StudioWork, note = "") =>
    run(async () => {
      const response = await call("/api/creative", "POST", {
        ...brief,
        revision: note,
        previous: parent ? parent.draft.text : "",
        previousScore: parent?.form === "music" ? parent.draft.score : undefined,
      });
      const { data } = (await response.json()) as { data: unknown };
      const work = newStudioWork({
        ...brief,
        draft: creativeDraftSchema.parse(data),
        source: parent ? "Revision" : "AI-assisted draft",
        ...(parent ? { parentId: parent.id, note } : {}),
      });
      add(work);
      setCurrentId(work.id);
      setRevision("");
    });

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
    setError(null);
  }

  async function generateImage() {
    if (!current) return;
    const { id } = current;
    await run(async () => {
      if (!signedIn) throw new Refused("sign_in_required");
      const response = await call("/api/images", "POST", { prompt: imagePrompt });
      update(id, { image: ((await response.json()) as { url: string }).url });
    });
  }

  function audition() {
    const sketch = morningSketchWork({
      feeling: t("example"),
      style: t("sketch.style"),
      title: t("sketch.title"),
      text: t("sketch.text"),
    });
    setFeeling(sketch.feeling);
    setForm(sketch.form);
    setStyle(sketch.style);
    setError(null);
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
