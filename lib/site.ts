import { defineBrand } from "@bitbaum/design-tokens/brand";

/**
 * What this product is called and where it lives — written once, when the
 * product was created from bitbaum/fleet templates/app, and nowhere else.
 *
 * Roadmap and changelog are not here: ROADMAP.md and CHANGELOG.md are their one
 * source, and /roadmap and /changelog render them (lib/content.ts).
 *
 * The brand contract (@bitbaum/design-tokens/brand): renaming the product is
 * an edit to this object. `design-tokens-brand-check` in `verify` fails if the
 * name is typed anywhere else.
 */
export const brand = defineBrand({
  name: "OrangeCat Studio",
  slug: "studio",
  domain: "studio.orangecat.ch",
  promise: "Start with a feeling. Find its form.",
  promiseHow:
    "Turn a memory, feeling or scene into music, writing or artistic direction. Create and revise together.",
  /** The public origin. The box env may override it (NEXT_PUBLIC_APP_URL). */
  url: process.env.NEXT_PUBLIC_APP_URL || undefined,
  sourceUrl: "https://github.com/bitbaum/studio",
});

/** The older shape, derived from `brand`, for code that reads SITE. */
export const SITE = {
  slug: brand.slug,
  title: brand.name,
  url: brand.url,
  repo: brand.sourceUrl ?? "",
} as const;
