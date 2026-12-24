import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { OpenTable } from "@/components/tables/OpenTable";
import { button, link, shell } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { getSession } from "@/lib/auth/session";
import { isDatabaseConfigured } from "@/lib/db/client";
import { ROUTES, tablePath } from "@/lib/routes";
import { NAME_MAX, QUESTIONS, type QuestionKey, type TableStatus } from "@/lib/tables/rules";
import { tablesOf } from "@/lib/tables/store";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({
    locale: toLocale((await params).locale),
    namespace: "Tables",
  });
  return { title: t("title"), description: t("lede") };
}

/** Rendered per request, so nobody is always offered the same first question. */
function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export default async function TablesPage({ params }: Props) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("Tables");
  const format = await getFormatter();
  const session = await getSession();
  const mine = session && isDatabaseConfigured() ? await tablesOf(session.user.id) : [];
  return (
    <div className={`${shell} grid gap-12 py-10 sm:py-16`}>
      <header>
        <h1 className="font-display text-display-2 text-balance">{t("title")}</h1>
        <p className="mt-4 text-lg text-fg-secondary">{t("lede")}</p>
        <ol className="mt-8 grid gap-4 sm:grid-cols-3">
          {(["one", "two", "three"] as const).map((step) => (
            <li key={step} className="border-t border-strong pt-3">
              {t(`steps.${step}`)}
            </li>
          ))}
        </ol>
      </header>
      {session ? (
        <OpenTable
          myName={(session.user.name ?? "").slice(0, NAME_MAX)}
          ideas={shuffled(QUESTIONS)}
        />
      ) : (
        <div className="grid justify-items-start gap-3">
          <Link
            href={`${ROUTES.signIn}?next=${encodeURIComponent(ROUTES.tables)}`}
            className={button}
          >
            {t("signIn")}
          </Link>
          <p className="mb-0 text-sm text-fg-secondary">{t("guests")}</p>
        </div>
      )}
      {mine.length > 0 && (
        <section>
          <h2 className="text-xl font-semibold">{t("mine")}</h2>
          <ul className="mt-3 divide-y divide-subtle">
            {mine.map((row) => (
              <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                <Link href={tablePath(row.id)} className={`${link} text-fg-primary`}>
                  {row.question ?? t(`questions.${row.questionKey as QuestionKey}`)}
                </Link>
                <span className="text-sm text-fg-secondary">
                  {t(`status.${row.status as TableStatus}`)} ·{" "}
                  {format.dateTime(row.createdAt, { dateStyle: "medium" })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
