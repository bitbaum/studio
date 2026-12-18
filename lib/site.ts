import { defineBrand } from "@bitbaum/design-tokens/brand";

/**
 * What this product is called and where it lives — written once, when the
 * product was created from bitbaum/fleet templates/app, and nowhere else.
 *
 * Problem, solution, mission, vision, roadmap and changelog are NOT here: they
 * have one producer, the Loki project profile (fleet AGENTS.md, "The identity
 * contract"), and the roadmap and changelog pages render it.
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

/** The fleet map: Loki's published profile of every product, roadmap included. */
export const FLEET_MAP_URL = "https://loki.orangecat.ch/api/fleet/map";
export const FLEET_PROFILE_URL = `https://loki.orangecat.ch/fleet/${SITE.slug}`;
