"use client";

import { type Tone } from "@/lib/posts";
import { useScrolled } from "@zoonk/ui/hooks/use-scrolled";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";

/** Sticky: at rest it wears its post's color (`tones`, by path), and paper once the page scrolls. */
export function HeaderSurface({
  children,
  tones,
}: {
  children: ReactNode;
  tones: Readonly<Record<string, Tone>>;
}) {
  const scrolled = useScrolled();
  const pathname = usePathname();

  return (
    <header
      className="st-top"
      data-scrolled={scrolled || undefined}
      data-tone={tones[pathname] ?? "paper"}
    >
      {children}
    </header>
  );
}
