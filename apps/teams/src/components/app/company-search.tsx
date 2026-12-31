"use client";

import { SidebarSearch } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { createOnDemandPalette } from "@zoonk/ui/lib/on-demand-palette";
import { useExtracted } from "next-intl";

const always = () => true;

const useCompanyPalette = createOnDemandPalette(() => import("./company-palette"));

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
