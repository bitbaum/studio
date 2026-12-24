import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Table } from "@/components/tables/Table";
import { toLocale } from "@/i18n/routing";
import { getSession } from "@/lib/auth/session";
import { isDatabaseConfigured } from "@/lib/db/client";
import { askerAt } from "@/lib/tables/http";
import { NAME_MAX } from "@/lib/tables/rules";
import { viewTable } from "@/lib/tables/store";

type Props = { params: Promise<{ locale: string; id: string }> };

/** The link is the invitation, so what a chat shows of it says nothing about the table. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({
    locale: toLocale((await params).locale),
    namespace: "Tables",
  });
  return {
    title: t("invitation"),
    description: t("lede"),
    robots: { index: false, follow: false },
  };
}

export default async function TablePage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(toLocale(locale));
  if (!isDatabaseConfigured()) notFound();
  const view = await viewTable(id, await askerAt(id));
  if (!view) notFound();
  const session = await getSession();
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
      <Table first={view} myName={(session?.user.name ?? "").slice(0, NAME_MAX)} />
    </div>
  );
}
