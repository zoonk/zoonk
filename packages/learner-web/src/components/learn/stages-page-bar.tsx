"use client";

import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { useExtracted } from "next-intl";

/** The bar of a page that goes back to All stages. */
export function StagesPageBar({ root = false, title }: { root?: boolean; title?: string }) {
  const t = useExtracted();

  return (
    <LearnPageBar
      back={{ href: "/plan", label: t("All stages") }}
      root={root && "tab"}
      title={title}
    />
  );
}
