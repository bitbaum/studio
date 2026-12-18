"use client";

import { useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { StudioComposer } from "./StudioComposer";
import { WorkView } from "./WorkView";
import { WorksList } from "./WorksList";
import { EXAMPLE } from "./morningSketch";
import { useCreativeStudio } from "./useCreativeStudio";

export function CreativeStudio() {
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
        aria-label="Your work"
        aria-busy={busy}
      >
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-status-negative bg-surface-base p-4 text-status-negative"
          >
            <p className="mb-0 text-sm font-medium">{error}</p>
            {needsLogin && (
              <Link
                className="inline-flex min-h-11 items-center text-sm text-fg-primary underline"
                href={`${ROUTES.signIn}?next=${encodeURIComponent(ROUTES.home)}`}
              >
                Sign in to create
              </Link>
            )}
          </div>
        )}
        {busy && (
          <p role="status" className="mb-4 text-fg-secondary">
            Working on it… this takes about half a minute.
          </p>
        )}
        {current ? (
          <WorkView studio={studio} work={current} />
        ) : (
          <div className="rounded-xl border border-subtle bg-surface-raised p-6 sm:p-8">
            <p className="font-display text-2xl font-semibold text-fg-primary">
              One moment. Many possible works.
            </p>
            <p className="mt-4 leading-relaxed text-fg-secondary">“{EXAMPLE}”</p>
            <p className="mt-6 mb-0 text-sm text-fg-secondary">
              Begin with a short instrumental sketch, a poem or an opening scene. Then try the same
              feeling in another form, or say what to change. Every version is kept.
            </p>
          </div>
        )}
        <WorksList studio={studio} />
        <p className="mt-5 text-sm leading-relaxed text-fg-tertiary">
          Music is a short synthesized instrumental, with limited timbres. Lyrics are text. Film and
          animation produce treatments; physical paintings and finished productions need a human or
          production service.
        </p>
      </section>
    </div>
  );
}
