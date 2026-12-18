"use client";
import { button, buttonQuiet, card, input, label } from "@/components/ui";
import { CREATIVE_FORMS, type CreativeForm } from "@/lib/creative/brief";
import { EXAMPLE } from "./morningSketch";
import type { CreativeStudioState } from "./useCreativeStudio";

/** The brief: a feeling, a form, a style. */
export function StudioComposer({ studio }: { studio: CreativeStudioState }) {
  const { ready, busy, feeling, setFeeling, form, setForm, style, setStyle } = studio;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void studio.create();
      }}
      className={`${card} space-y-6`}
    >
      <div>
        <label htmlFor="studio-feeling" className={label}>
          What does it feel like?
        </label>
        <textarea
          id="studio-feeling"
          rows={5}
          maxLength={2000}
          required
          minLength={3}
          value={feeling}
          onChange={(e) => setFeeling(e.target.value)}
          placeholder={EXAMPLE}
          disabled={busy}
          className={`${input} mt-2 py-3`}
        />
      </div>
      <fieldset disabled={busy}>
        <legend className={label}>Give it a form</legend>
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
                <span>{CREATIVE_FORMS[key].label}</span>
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
        <p className="mt-3 mb-0 text-sm text-fg-secondary">{CREATIVE_FORMS[form].detail}.</p>
      </fieldset>
      <div>
        <label htmlFor="studio-style" className={label}>
          Style or genre <span className="font-normal text-fg-tertiary">(optional)</span>
        </label>
        <input
          id="studio-style"
          className={`${input} mt-2`}
          maxLength={160}
          value={style}
          onChange={(e) => setStyle(e.target.value)}
          placeholder="Dream pop, spare piano, magical realism…"
          disabled={busy}
        />
      </div>
      <button
        type="submit"
        className={`${button} w-full`}
        disabled={!ready || busy || feeling.trim().length < 3}
        aria-busy={busy}
      >
        {busy ? "Creating…" : `Create ${CREATIVE_FORMS[form].label.toLowerCase()}`}
      </button>
      <p className="mb-0 text-sm text-fg-tertiary">
        {studio.signedIn
          ? "Your brief is sent when you create. Your works are kept on your account, on every device, until you delete them. Nothing is posted anywhere."
          : "No account needed. Your brief is sent when you create. Your works stay on this device until you delete them. Nothing is posted anywhere."}
      </p>
      <button
        type="button"
        className={`${buttonQuiet} w-full border-transparent text-fg-secondary`}
        onClick={studio.audition}
        disabled={!ready || busy}
      >
        Listen to the morning sketch
      </button>
    </form>
  );
}
