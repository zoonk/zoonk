"use client";

import { Button } from "@zoonk/ui/components/button";
import { SidebarSearch } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function SearchButton() {
  const t = useExtracted();
  return <SidebarSearch label={t("Search or ask…")} onClick={openCommandPalette} />;
}

export function SearchGlass() {
  const t = useExtracted();

  return (
    <Button
      aria-haspopup="dialog"
      aria-label={t("Search or ask…")}
      onClick={openCommandPalette}
      size="icon-bar"
      variant="ghost"
    >
      <SearchIcon aria-hidden="true" className="size-5" />
    </Button>
  );
}
