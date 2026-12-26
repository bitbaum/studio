"use client";
import { useTranslations } from "next-intl";
import { Dictate } from "@/components/Dictate";
import { button, buttonQuiet, card, label } from "@/components/ui";
import { CREATIVE_FORMS, type CreativeForm } from "@/lib/creative/brief";
import { FEELING_MAX } from "@/lib/creative/handover";
import type { CreativeStudioState } from "./useCreativeStudio";

/** The brief: a feeling, a form, a style. */
export function StudioComposer({ studio }: { studio: CreativeStudioState }) {
  const { ready, busy, feeling, setFeeling, form, setForm, style, setStyle } = studio;
  const t = useTranslations("Studio");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void studio.create();
      }}
      className={`${card} space-y-6`}
    >
      <Dictate
        label={t("feeling")}
        rows={5}
        maxLength={FEELING_MAX}
        required
        value={feeling}
        onValueChange={setFeeling}
        placeholder={t("example")}
        disabled={busy}
      />
      <fieldset disabled={busy}>
        <legend className={label}>{t("form")}</legend>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(Object.keys(CREATIVE_FORMS) as CreativeForm[]).map((key) => {
            const active = form === key;
            return (
              <label
                key={key}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg-primary ${
                  active
                    ? "border-fg-primary bg-surface-overlay font-medium text-fg-primary"
                    : "border-default text-fg-secondary hover:bg-surface-hover hover:text-fg-primary"
                }`}
              >
                <input
                  type="radio"
                  name="creative-form"
                  value={key}
                  checked={active}
                  onChange={() => setForm(key)}
                  className="sr-only"
                />
                <span>{t(`forms.${key}.name`)}</span>
                {active && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-fg-primary"
                    aria-hidden="true"
                  />
                )}
              </label>
            );
          })}
        </div>
        <p className="mt-3 mb-0 text-sm text-fg-secondary">{t(`forms.${form}.detail`)}</p>
      </fieldset>
      <Dictate
        label={t("style")}
        multiline={false}
        maxLength={160}
        value={style}
        onValueChange={setStyle}
        placeholder={t("stylePlaceholder")}
        disabled={busy}
      />
      <button
        type="submit"
        className={`${button} w-full`}
        disabled={!ready || busy || feeling.trim().length < 3}
        aria-busy={busy}
      >
        {busy ? t("creating") : t("create", { form: t(`forms.${form}.name`) })}
      </button>
      <p className="mb-0 text-sm text-fg-tertiary">
        {t(studio.signedIn ? "keptOnAccount" : "keptHere")}
      </p>
      <button
        type="button"
        className={`${buttonQuiet} w-full border-transparent text-fg-secondary`}
        onClick={studio.audition}
        disabled={!ready || busy}
      >
        {t("listen")}
      </button>
    </form>
  );
}
