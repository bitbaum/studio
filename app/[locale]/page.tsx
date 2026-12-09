import { setRequestLocale } from "next-intl/server";
import { StudioApp } from "@/components/studio/StudioApp";
import { link } from "@/components/ui";
import { toLocale } from "@/i18n/routing";
import { ORANGECAT_ORIGIN } from "@/lib/orangecat";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-display-2 text-fg-primary">
            Start with a feeling. Find its form.
          </h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-fg-secondary">
            Standalone creative studio for original music sketches, poems, lyrics, stories, artwork
            prompts, and film treatments — with one-click handoff to publish and fund on OrangeCat.
          </p>
        </div>
        <a href={ORANGECAT_ORIGIN} target="_blank" rel="noopener noreferrer" className={link}>
          Back to OrangeCat &rarr;
        </a>
      </div>

      <StudioApp />
    </div>
  );
}
