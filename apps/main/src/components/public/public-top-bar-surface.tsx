"use client";

import { useScrolled } from "@zoonk/ui/hooks/use-scrolled";
import { observeStartHeader } from "./page-start";

/** Sticky on the paper; a hairline under it once the page has scrolled. */
export function PublicTopBarSurface({ children }: { children: React.ReactNode }) {
  const scrolled = useScrolled();

  return (
    <header className="st-top" data-scrolled={scrolled || undefined} ref={observeStartHeader}>
      {children}
    </header>
  );
}
