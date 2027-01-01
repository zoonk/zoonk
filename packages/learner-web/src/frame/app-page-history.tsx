"use client";

import { markAppEntry } from "@zoonk/learn/shell/app-history";
import { useSearchParams, useSelectedLayoutSegments } from "next/navigation";
import { Suspense, useLayoutEffect } from "react";
import { usePathname } from "../i18n/navigation";

/** Sections leave as a whole; onboarding's way out skips its own screens, which would only lead back into it. */
const APP_SECTIONS = new Set(["(settings)", "(stats)", "(catalog)", "(onboarding)"]);

function MarkAppEntry() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const section = useSelectedLayoutSegments().find((segment) => APP_SECTIONS.has(segment));

  // In the commit that writes the page's history entry, so no tap finds the entry unmarked.
  useLayoutEffect(() => {
    markAppEntry(section);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Each page, and each view of one, is a new history entry to mark.
  }, [pathname, search, section]);

  return null;
}

/** In the layout of every page a task's ✕ can go back to, the public course pages included. */
export function AppPageHistory() {
  return (
    <Suspense fallback={null}>
      <MarkAppEntry />
    </Suspense>
  );
}
