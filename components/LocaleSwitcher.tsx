"use client";

import { useLocale } from "next-intl";
import { SiteLocaleSwitch } from "@bitbaum/sitekit/react";
import { usePathname } from "@/i18n/navigation";
import { localeNames, routing } from "@/i18n/routing";

/**
 * The same page in another language: sitekit's one compact "EN ▾" switch
 * (0.12), so the masthead keeps room for the name on a phone. Each choice is
 * an hreflang link and the switch opens without JavaScript.
 */
export function LocaleSwitcher({ label }: { label: string }) {
  const pathname = usePathname();
  const current = useLocale();
  return (
    <SiteLocaleSwitch
      label={label}
      locales={routing.locales.map((locale) => ({
        href: `/${locale}${pathname === "/" ? "" : pathname}`,
        label: localeNames[locale],
        hreflang: locale,
        current: locale === current,
      }))}
    />
  );
}
