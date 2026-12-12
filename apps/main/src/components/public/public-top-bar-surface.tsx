"use client";

import { useScrolled } from "@zoonk/ui/hooks/use-scrolled";

/** Sticky on the paper; a hairline under it once the page has scrolled. */
export function PublicTopBarSurface({ children }: { children: React.ReactNode }) {
  const scrolled = useScrolled();

  return (
    <header className="st-top" data-scrolled={scrolled || undefined}>
      {children}
    </header>
  );
}
