"use client";

import { markAppEntry } from "@zoonk/learn/shell/app-history";
import { AfterHydration } from "@zoonk/ui/components/after-hydration";
import { useSelectedLayoutSegments } from "next/navigation";
import { useLayoutEffect } from "react";
import { usePathname } from "../i18n/navigation";

/** Sections leave as a whole; onboarding's way out skips its own screens, which would only lead back into it. */
const APP_SECTIONS = new Set(["(settings)", "(stats)", "(catalog)", "(onboarding)"]);

function MarkAppEntry() {
  const pathname = usePathname();
  const section = useSelectedLayoutSegments().find((segment) => APP_SECTIONS.has(segment));

  // In the commit that writes the page's history entry, so no tap finds the entry unmarked.
  useLayoutEffect(() => {
    markAppEntry(section);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Each page is a new history entry to mark.
  }, [pathname, section]);

  return null;
}

/** So a full-screen task's ✕ goes back to the page that opened it. */
export function AppPageHistory() {
  return (
    <AfterHydration>
      <MarkAppEntry />
    </AfterHydration>
  );
}
