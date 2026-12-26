"use client";
import { useFormatter, useTranslations } from "next-intl";
import type { CreativeStudioState } from "./useCreativeStudio";

/** Every work kept here. Opening one puts its brief back on the left. */
export function WorksList({ studio }: { studio: CreativeStudioState }) {
  const t = useTranslations("Studio");
  const format = useFormatter();
  const when = (iso: string) => {
    const day = new Date(iso);
    return Number.isNaN(day.getTime())
      ? null
      : format.dateTime(day, { dateStyle: "medium", timeStyle: "short" });
  };
  const { works, current } = studio;
  if (works.length < 2) return null;
  return (
    <section aria-labelledby="studio-works" className="mt-8">
      <h2 id="studio-works" className="font-display text-lg font-semibold text-fg-primary">
        {t("works")} <span className="font-normal text-fg-tertiary">({works.length})</span>
      </h2>
      <ul className="mt-3 divide-y divide-subtle overflow-hidden rounded-xl border border-subtle bg-surface-raised">
        {works.map((work) => {
          const isCurrent = work.id === current?.id;
          return (
            <li
              key={work.id}
              className={`flex items-center gap-2 pr-2 transition-colors ${isCurrent ? "bg-surface-overlay" : "hover:bg-surface-hover"}`}
            >
              <button
                type="button"
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => studio.open(work.id)}
                disabled={studio.busy}
                className={`flex min-h-14 min-w-0 flex-1 flex-col justify-center border-l-2 px-4 py-2 text-left ${isCurrent ? "border-fg-primary text-fg-primary" : "border-transparent text-fg-secondary hover:text-fg-primary"}`}
              >
                <span className="block truncate font-medium">{work.draft.title}</span>
                <span className="block text-xs text-fg-tertiary">
                  {[
                    t(`forms.${work.form}.name`),
                    work.parentId && t("revision"),
                    when(work.createdAt),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
              <button
                type="button"
                aria-label={t("delete", { title: work.draft.title })}
                disabled={studio.busy}
                onClick={() => {
                  const question = t(studio.signedIn ? "deleteEverywhere" : "deleteHere", {
                    title: work.draft.title,
                  });
                  if (window.confirm(question)) studio.removeWork(work.id);
                }}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-tertiary hover:text-fg-primary"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
