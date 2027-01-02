"use client";

import { BarSearch, SidebarSearch } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { createOnDemandPalette } from "@zoonk/ui/lib/on-demand-palette";
import { useExtracted } from "next-intl";

const always = () => true;

const useCompanyPalette = createOnDemandPalette(() => import("./company-palette"));

/** It opens the one palette, which the sidebar holds. */
export function CompanyBarSearch() {
  const t = useExtracted();
  return <BarSearch label={t("Search")} onClick={openCommandPalette} />;
}

export function CompanySearch() {
  const t = useExtracted();
  const Palette = useCompanyPalette({ shouldPreload: always })?.default;

  return (
    <>
      <SidebarSearch label={t("Search…")} onClick={openCommandPalette} />
      {Palette && <Palette />}
    </>
  );
}
