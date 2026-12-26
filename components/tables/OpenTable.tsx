"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { button, card, errorText, input, label, link } from "@/components/ui";
import { useRouter } from "@/i18n/navigation";
import { call } from "@/lib/call";
import { tablePath } from "@/lib/routes";
import {
  MAX_SEATS,
  MIN_SEATS,
  NAME_MAX,
  QUESTION_MAX,
  IDEAS,
  TONES,
  type QuestionKey,
  type Tone,
} from "@/lib/tables/rules";
import { Dictate } from "@/components/Dictate";
import { useTask } from "./useTask";

const chip = (active: boolean) =>
  `flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-4 text-center transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
    active
      ? "border-fg-primary bg-fg-primary text-surface-page"
      : "border-default text-fg-secondary hover:bg-surface-hover hover:text-fg-primary"
  }`;

/** `ideas`: the questions on offer, shuffled by the server for this visit. */
export function OpenTable({ myName, ideas }: { myName: string; ideas: QuestionKey[] }) {
  const t = useTranslations("Tables");
  const problem = useTranslations("Problems");
  const locale = useLocale();
  const router = useRouter();
  const [asked, setAsked] = useState<QuestionKey | null>(null);
  const [page, setPage] = useState(0);
  const from = (page * IDEAS) % ideas.length;
  const shown = ideas.slice(from, from + IDEAS);
  const [own, setOwn] = useState("");
  const [tone, setTone] = useState<Tone>("gentle");
  const [seats, setSeats] = useState(3);
  const [name, setName] = useState(myName);
  const [adult, setAdult] = useState(false);
  const { busy, failed, run } = useTask();
  const ready =
    name.trim() && (asked !== null || own.trim().length >= 3) && (tone !== "raw" || adult);

  return (
    <form
      className={`${card} grid gap-8`}
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const response = await call("/api/tables", "POST", {
            name,
            questionKey: asked,
            question: asked === null ? own : null,
            tone,
            seats,
            locale,
            adult,
          });
          router.push(tablePath(((await response.json()) as { id: string }).id));
        });
      }}
    >
      <div>
        <Dictate
          label={t("open.question")}
          placeholder={t("open.ownPlaceholder")}
          multiline={false}
          value={own}
          onValueChange={(next) => {
            setOwn(next);
            setAsked(null);
          }}
          maxLength={QUESTION_MAX}
        />
        <fieldset className="mt-5">
          <legend className="text-sm text-fg-secondary">{t("open.ideas")}</legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {shown.map((key) => (
              <label key={key} className={chip(asked === key)}>
                <input
                  type="radio"
                  name="question"
                  className="sr-only"
                  checked={asked === key}
                  onChange={() => {
                    setAsked(key);
                    setOwn("");
                  }}
                />
                {t(`questions.${key}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="button"
          className={`${link} mt-2`}
          onClick={() => {
            setPage(page + 1);
            setAsked(null);
          }}
        >
          {t("open.more")}
        </button>
      </div>

      <fieldset>
        <legend className={label}>{t("open.tone")}</legend>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {TONES.map((key) => (
            <label key={key} className={chip(tone === key)}>
              <input
                type="radio"
                name="tone"
                className="sr-only"
                checked={tone === key}
                onChange={() => setTone(key)}
              />
              {t(`tones.${key}.name`)}
            </label>
          ))}
        </div>
        <p className="mb-0 mt-3 text-sm text-fg-secondary">{t(`tones.${tone}.note`)}</p>
        {tone === "raw" && <Adult checked={adult} onChange={setAdult} />}
      </fieldset>

      <fieldset>
        <legend className={label}>{t("open.seats")}</legend>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, n) => n + MIN_SEATS).map((n) => (
            <label key={n} className={chip(seats === n)}>
              <input
                type="radio"
                name="seats"
                className="sr-only"
                checked={seats === n}
                onChange={() => setSeats(n)}
              />
              {n}
            </label>
          ))}
        </div>
      </fieldset>

      <Name value={name} onChange={setName} />
      {failed && (
        <p role="alert" className={errorText}>
          {problem(failed)}
        </p>
      )}
      <button type="submit" className={`${button} w-full`} disabled={busy || !ready}>
        {t("open.submit")}
      </button>
    </form>
  );
}

export function Name({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const t = useTranslations("Tables");
  return (
    <div>
      <label htmlFor="table-name" className={label}>
        {t("name")}
      </label>
      <input
        id="table-name"
        className={`${input} mt-2`}
        value={value}
        maxLength={NAME_MAX}
        autoComplete="nickname"
        onChange={({ target }) => onChange(target.value)}
      />
    </div>
  );
}

export function Adult({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (adult: boolean) => void;
}) {
  const t = useTranslations("Tables");
  return (
    <label className="mt-2 flex min-h-11 items-center gap-3">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-accent"
        checked={checked}
        onChange={({ target }) => onChange(target.checked)}
      />
      <span>{t("adult")}</span>
    </label>
  );
}
