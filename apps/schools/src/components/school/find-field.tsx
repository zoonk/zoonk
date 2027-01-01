"use client";

import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** On a phone, the one search of the app, where somebody looks for a person or a class. A computer has it beside the page. */
export function FindField() {
  const t = useExtracted();

  return (
    <button
      className="border-input text-muted-foreground focus-visible:ring-ring/50 flex h-12 w-full items-center gap-3 rounded-xl border px-4 text-start text-base outline-none focus-visible:ring-[3px] lg:hidden"
      onClick={() => openCommandPalette()}
      type="button"
    >
      <SearchIcon aria-hidden="true" className="size-5 shrink-0" />
      {t({ description: "A field that finds anybody at a school.", message: "A name or a class" })}
    </button>
  );
}
