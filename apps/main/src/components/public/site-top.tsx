"use client";

import { type Tone } from "@/components/marketing/poster-field";
import { useScrolled } from "@zoonk/ui/hooks/use-scrolled";
import { type ReactNode, type Ref } from "react";

/** Sticky: at rest it wears its page's first field (`tone`), and paper once the page has scrolled. */
export function SiteTop({
  children,
  ref,
  tone = "paper",
}: {
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  tone?: Tone;
}) {
  const scrolled = useScrolled();

  return (
    <header className="st-top" data-scrolled={scrolled || undefined} data-tone={tone} ref={ref}>
      {children}
    </header>
  );
}
