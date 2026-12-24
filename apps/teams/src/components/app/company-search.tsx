"use client";

import { SidebarSearch } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { createPaletteOnDemand } from "@zoonk/ui/lib/palette-on-demand";
import { useExtracted } from "next-intl";

const useCompanyPalette = createPaletteOnDemand(() => import("./company-palette"));

/** The box under the company's name. It and ⌘K are on the pages with the sidebar, never over a task. */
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
