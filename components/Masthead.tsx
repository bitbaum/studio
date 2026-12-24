"use client";

import { SiteMasthead } from "@bitbaum/sitekit/react";
import type { ComponentProps } from "react";
import { Link, usePathname } from "@/i18n/navigation";

/** sitekit's header, told which page this is so the link to it can say so. */
export function Masthead(
  props: Omit<ComponentProps<typeof SiteMasthead>, "currentPath" | "Link" | "appearance">,
) {
  return (
    <SiteMasthead appearance="application" {...props} currentPath={usePathname()} Link={Link} />
  );
}
