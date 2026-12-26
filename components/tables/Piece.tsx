"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { button, buttonQuiet, errorText, link } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { call } from "@/lib/call";
import { ROUTES } from "@/lib/routes";
import type { Form } from "@/lib/tables/rules";
import type { CutView, TableView } from "@/lib/tables/store";
import { RoundTable } from "./RoundTable";
import { useCutPlayer } from "./useCutPlayer";
import { useTask } from "./useTask";

/** The piece: heard first, read after. Three cuts of the same words, one at a time. */
export function Piece({
  table,
  question,
  refresh,
}: {
  table: TableView;
  question: string;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("Tables");
  const [form, setForm] = useState<Form>(table.cuts[0]!.form);
  const cut = table.cuts.find((c) => c.form === form) ?? table.cuts[0]!;
  return (
    <div className="grid gap-8">
      <p className="mb-0 text-fg-secondary">{question}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("piece.ways")}>
        {table.cuts.map((other) => (
          <button
            key={other.form}
            aria-pressed={other.form === cut.form}
            className={`min-h-11 rounded-lg border px-4 ${
              other.form === cut.form
                ? "border-fg-primary text-fg-primary"
                : "border-transparent text-fg-secondary hover:bg-surface-hover"
            }`}
            onClick={() => setForm(other.form)}
          >
            {t(`forms.${other.form}`)}
          </button>
        ))}
      </div>
      <Cut key={cut.form} table={table} cut={cut} refresh={refresh} />
    </div>
  );
}

function Cut({
  table,
  cut,
  refresh,
}: {
  table: TableView;
  cut: CutView;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("Tables");
  const problem = useTranslations("Problems");
  const player = useCutPlayer(`/api/tables/${table.id}/cut?form=${cut.form}`);
  const [read, setRead] = useState(false);
  const vote = useTask();
  const { at, state } = player;
  const now = cut.lines.findLastIndex((line) => at >= line.from - 0.1);
  const live = state === "playing" || state === "paused";
  const line = live ? cut.lines[now] : undefined;
  const speaking = line && at <= line.to + 0.3 ? line.seat : null;
  const all = read || state === "ended";
  const mine = table.you?.favourite === cut.form;

  // The line being heard stays in sight on a phone.
  useEffect(() => {
    if (state !== "playing" || now < 0) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(`line-${now}`)
      ?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [now, state]);

  return (
    <article className="grid gap-8">
      <h1 className="font-display text-display-2 text-balance first-letter:uppercase">
        {cut.title}
      </h1>
      <div className="grid items-start gap-10 sm:grid-cols-2">
        <div className="grid justify-items-center gap-6 sm:sticky sm:top-24">
          <RoundTable
            table={table}
            speaking={speaking}
            label={t("around", { count: table.people.length })}
          >
            <button
              className="grid size-20 place-items-center rounded-full bg-fg-primary text-surface-page hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:opacity-60"
              onClick={player.toggle}
              disabled={state === "loading"}
              aria-label={t(state === "playing" ? "piece.pause" : "piece.play")}
            >
              <svg viewBox="0 0 24 24" className="size-9" fill="currentColor" aria-hidden="true">
                {state === "playing" ? (
                  <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
                ) : (
                  <path d="M8 5v14l11-7z" />
                )}
              </svg>
            </button>
          </RoundTable>
          {state === "failed" && (
            <p role="alert" className={errorText}>
              {t("piece.noSound")}
            </p>
          )}
        </div>
        <div className="min-h-60">
          {!live && !all && (
            <div className="grid justify-items-start gap-4">
              <p className="text-xl">{t("piece.ready", { seconds: Math.round(cut.seconds) })}</p>
              <p className="text-fg-secondary">{t(cut.heard ? "piece.yours" : "piece.typed")}</p>
              <button className={link} onClick={() => setRead(true)}>
                {t("piece.read")}
              </button>
            </div>
          )}
          {(live || all) && (
            <div className="text-xl leading-relaxed">
              {cut.lines.map((entry, n) => {
                const shown = all || n <= now;
                const current = live && n === now;
                return (
                  <p
                    key={n}
                    id={`line-${n}`}
                    aria-hidden={!shown}
                    className={`mb-0 scroll-my-24 transition-[opacity,color] duration-700 motion-reduce:transition-none ${entry.gap ? "mt-8" : "mt-1"} ${
                      shown ? "opacity-100" : "opacity-0"
                    } ${current || !live ? "text-fg-primary" : "text-fg-tertiary"}`}
                  >
                    {entry.text}
                  </p>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-subtle pt-6">
        <button
          className={mine ? button : buttonQuiet}
          aria-pressed={mine}
          disabled={vote.busy}
          onClick={() =>
            vote.run(async () => {
              await call(`/api/tables/${table.id}/seat`, "PATCH", { form: cut.form });
              await refresh();
            })
          }
        >
          {t("piece.best")}
        </button>
        {cut.chosenBy.length > 0 && (
          <span className="text-fg-secondary">
            {t("piece.chosenBy", { names: cut.chosenBy.join(", ") })}
          </span>
        )}
        <Link href={ROUTES.tables} className={`${link} sm:ml-auto`}>
          {t("another")}
        </Link>
      </div>
      {vote.failed && (
        <p role="alert" className={errorText}>
          {problem(vote.failed)}
        </p>
      )}
      <p className="mb-0 text-sm text-fg-tertiary">{t("piece.private")}</p>
    </article>
  );
}
