"use client";

import { type Tone } from "@/lib/posts";
import { SiteTop } from "@zoonk/ui/components/site-top";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";

/** The site's header, which at rest wears its post's color (`tones`, by path). */
export function HeaderSurface({
  children,
  tones,
}: {
  children: ReactNode;
  tones: Readonly<Record<string, Tone>>;
}) {
  return <SiteTop tone={tones[usePathname()]}>{children}</SiteTop>;
}
