import { getTranslations, setRequestLocale } from "next-intl/server";
import { CreativeStudio } from "@/components/studio/CreativeStudio";
import { link } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { ROUTES } from "@/lib/routes";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("Tables");

  return (
    <section
      aria-label="Creative Studio"
      className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12"
    >
      <h1 className="max-w-2xl font-display text-display-2 text-fg-primary">
        Start with a feeling. Find its form.
      </h1>
      <p className="mt-4 max-w-xl text-lg text-fg-secondary">
        A memory, a place, a moment you cannot quite explain. Turn it into something you can hear,
        read or develop, then change it together.
      </p>
      <Link href={ROUTES.tables} className={`${link} mt-4 text-fg-primary`}>
        {t("teaser")}
      </Link>
      <CreativeStudio />
    </section>
  );
}
