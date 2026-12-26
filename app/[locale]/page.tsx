import { getTranslations, setRequestLocale } from "next-intl/server";
import { CreativeStudio } from "@/components/studio/CreativeStudio";
import { link } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { ROUTES } from "@/lib/routes";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("Studio");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="max-w-2xl font-display text-display-2 text-balance text-fg-primary">
        {t("title")}
      </h1>
      <p className="mt-4 max-w-xl text-lg text-fg-secondary">{t("lede")}</p>
      <div className="mt-4 flex flex-wrap gap-x-6">
        <Link href={ROUTES.chat} className={link}>
          {t("toChat")}
        </Link>
        <Link href={ROUTES.tables} className={link}>
          {t("toTables")}
        </Link>
      </div>
      <CreativeStudio />
    </div>
  );
}
