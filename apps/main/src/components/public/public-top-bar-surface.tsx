"use client";

import { type Tone } from "@/lib/public/tones";
import { useScrolled } from "@zoonk/ui/hooks/use-scrolled";
import { observeStartHeader } from "./page-start";

/** Sticky: at rest it wears its page's first field (`tone`), and paper once the page has scrolled. */
export function PublicTopBarSurface({
  children,
  tone = "paper",
}: {
  children: React.ReactNode;
  tone?: Tone;
}) {
  const scrolled = useScrolled();

  return (
    <header
      className="st-top"
      data-scrolled={scrolled || undefined}
      data-tone={tone}
      ref={observeStartHeader}
    >
      {children}
    </header>
  );
}
