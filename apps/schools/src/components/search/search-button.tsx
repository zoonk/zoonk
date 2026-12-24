"use client";

import { SidebarSearch } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { useExtracted } from "next-intl";

export function SearchButton() {
  const t = useExtracted();
  return <SidebarSearch label={t("Search or ask…")} onClick={openCommandPalette} />;
}
