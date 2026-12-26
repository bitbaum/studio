"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Markdown } from "@bitbaum/chatkit/react";
import { Dictate } from "@/components/Dictate";
import { button, buttonQuiet } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { CREATIVE_FORMS, type CreativeForm } from "@/lib/creative/brief";
import {
  studioFileName,
  studioWorkToMarkdown,
  studioWorkVersion,
  type StudioWork,
} from "@/lib/creative/works";
import {
  articleUrl,
  publishWithCatUrl,
  saveToThingsUrl,
  shareToOrangeCatUrl,
} from "@/lib/orangecat";
import { ROUTES } from "@/lib/routes";
import { SKETCH_ID } from "./morningSketch";
import { MusicPlayer } from "./MusicPlayer";
import { IMAGE_PROMPT, type CreativeStudioState } from "./useCreativeStudio";

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** One work: read it, hear it, take it with you, change it, or try another form. */
export function WorkView({ studio, work }: { studio: CreativeStudioState; work: StudioWork }) {
  const t = useTranslations("Studio");
  const { busy, revision, setRevision, imagePrompt, setImagePrompt } = studio;
  const [copied, setCopied] = useState(false);
  const version = studioWorkVersion(studio.works, work);
  const otherForms = (Object.keys(CREATIVE_FORMS) as CreativeForm[]).filter((f) => f !== work.form);

  async function copy() {
    try {
      await navigator.clipboard.writeText(studioWorkToMarkdown(work));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard refused: the download below still works.
    }
  }

  return (
    <article className="rounded-xl border border-subtle bg-surface-raised p-5 sm:p-6">
      <p className="mb-0 text-xs text-fg-tertiary">
        {[
          t(`forms.${work.form}.name`),
          version > 1 && t("version", { version }),
          t(work.id === SKETCH_ID ? "source.sketch" : "source.ai"),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <h2 className="mt-3 font-display text-2xl font-semibold text-fg-primary">
        {work.draft.title}
      </h2>
      {/* pre-line: a haiku's three lines stay three lines. Markdown keeps a
          single newline inside the paragraph, and plain CSS collapses it. */}
      <div className="mt-5 [&_.ck-md_p]:whitespace-pre-line">
        <Markdown text={work.draft.text} />
      </div>
      {work.draft.score && <MusicPlayer draft={work.draft} />}
      {work.form === "image" && (
        <div className="mt-5 space-y-3">
          <Dictate
            label={t("image.prompt")}
            rows={4}
            maxLength={IMAGE_PROMPT.max}
            value={imagePrompt}
            onValueChange={setImagePrompt}
            disabled={busy}
          />
          <button
            type="button"
            className={buttonQuiet}
            disabled={busy || imagePrompt.trim().length < IMAGE_PROMPT.min}
            onClick={() => void studio.generateImage()}
          >
            {t("image.make")}
          </button>
          <p className="mb-0 text-sm text-fg-secondary">
            {t.rich("image.note", {
              account: (words) => (
                <Link href={ROUTES.account} className="underline">
                  {words}
                </Link>
              ),
            })}
          </p>
          {work.image && (
            <Markdown
              text={
                "```chat_ui\n" +
                JSON.stringify({
                  type: "gallery",
                  title: work.draft.title,
                  images: [{ src: work.image, alt: work.draft.title }],
                }) +
                "\n```"
              }
            />
          )}
        </div>
      )}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" className={buttonQuiet} onClick={() => void copy()}>
          {t(copied ? "copied" : "copy")}
        </button>
        <button
          type="button"
          className={buttonQuiet}
          onClick={() =>
            downloadText(`${studioFileName(work.draft.title)}.md`, studioWorkToMarkdown(work))
          }
        >
          {t("download")}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <a href={articleUrl(work)} className={buttonQuiet}>
          {t("article")}
        </a>
        <a href={shareToOrangeCatUrl(work)} className={buttonQuiet}>
          {t("share")}
        </a>
      </div>
      <div className="mt-3">
        <a href={saveToThingsUrl(work)} className={`${button} w-full`}>
          {t("keep")}
        </a>
        <p className="mt-2 mb-0 text-sm text-fg-tertiary">{t("keepNote")}</p>
        <a href={publishWithCatUrl(work)} className={`${buttonQuiet} mt-3 w-full`}>
          {t("publish")}
        </a>
      </div>
      <div className="mt-6 border-t border-subtle pt-5">
        <Dictate
          label={t("change")}
          rows={2}
          maxLength={1000}
          value={revision}
          onValueChange={setRevision}
          placeholder={t("changePlaceholder")}
          disabled={busy}
        />
        <button
          type="button"
          className={`${button} mt-3`}
          disabled={busy || !revision.trim()}
          onClick={studio.revise}
        >
          {t("revise")}
        </button>
        <p className="mt-2 mb-0 text-sm text-fg-tertiary">{t("reviseNote")}</p>
      </div>
      <div className="mt-6 border-t border-subtle pt-5">
        <p className="mb-0 font-medium text-fg-primary">{t("tryAs")}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {otherForms.map((f) => (
            <button
              key={f}
              type="button"
              className={`${buttonQuiet} justify-start px-3 text-sm`}
              disabled={busy}
              onClick={() => studio.reinterpret(f)}
            >
              {t(`forms.${f}.name`)}
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
