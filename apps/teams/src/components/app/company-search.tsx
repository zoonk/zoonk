"use client";

import { SidebarSearch } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { createPaletteOnDemand } from "@zoonk/ui/lib/palette-on-demand";
import { useExtracted } from "next-intl";

const useCompanyPalette = createPaletteOnDemand(() => import("./company-palette"));

export function CompanySearch() {
  const t = useExtracted();
  const Palette = useCompanyPalette()?.default;

  return (
    <>
      <SidebarSearch label={t("Search…")} onClick={openCommandPalette} />
      {Palette && <Palette />}
    </>
  );
}
