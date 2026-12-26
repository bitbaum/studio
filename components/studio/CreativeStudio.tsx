"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { StudioComposer } from "./StudioComposer";
import { WorkView } from "./WorkView";
import { WorksList } from "./WorksList";
import { useCreativeStudio } from "./useCreativeStudio";

export function CreativeStudio() {
  const t = useTranslations("Studio");
  const problem = useTranslations("Problems");
  const studio = useCreativeStudio();
  const { current, busy, error, needsLogin } = studio;

  // On a phone the work lands below the brief, out of sight. Bring it up when
  // a new one arrives, but not when the page first opens on the last work.
  const resultRef = useRef<HTMLElement>(null);
  const shownId = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const id = current?.id ?? null;
    if (shownId.current !== undefined && id && id !== shownId.current) {
      const top = resultRef.current?.getBoundingClientRect().top ?? 0;
      if (top > window.innerHeight * 0.6 || top < 0) {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    shownId.current = id;
  }, [current?.id]);

  return (
    <div className="mt-8 grid items-start gap-8 lg:grid-cols-2">
      <StudioComposer studio={studio} />
      <section
        ref={resultRef}
        className="min-w-0 scroll-mt-20"
        aria-label={t("yourWork")}
        aria-busy={busy}
      >
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-status-negative bg-surface-base p-4 text-status-negative"
          >
            <p className="mb-0 text-sm font-medium">{problem(error)}</p>
            {needsLogin && (
              <Link
                className="inline-flex min-h-11 items-center text-sm text-fg-primary underline"
                href={`${ROUTES.signIn}?next=${encodeURIComponent(ROUTES.home)}`}
              >
                {t("signIn")}
              </Link>
            )}
          </div>
        )}
        {busy && (
          <p role="status" className="mb-4 text-fg-secondary">
            {t("working")}
          </p>
        )}
        {current ? (
          <WorkView studio={studio} work={current} />
        ) : (
          <div className="rounded-xl border border-subtle bg-surface-raised p-6 sm:p-8">
            <p className="font-display text-2xl font-semibold text-fg-primary">{t("emptyTitle")}</p>
            <p className="mt-4 leading-relaxed text-fg-secondary">{t("example")}</p>
            <p className="mt-6 mb-0 text-sm text-fg-secondary">{t("emptyBody")}</p>
          </div>
        )}
        <WorksList studio={studio} />
        <p className="mt-5 text-sm leading-relaxed text-fg-tertiary">{t("limits")}</p>
      </section>
    </div>
  );
}
