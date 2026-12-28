"use client";

import { type LearnTab } from "@zoonk/learn/shell/learn-tabs";
import { useSelectedLayoutSegments } from "next/navigation";
import { usePathname } from "../i18n/navigation";
import { getActiveTab } from "../lib/learn/active-tab";

export function useIsOnboarding(): boolean {
  return useSelectedLayoutSegments().includes("(onboarding)");
}

/** By the path, not the layout's segment: a pushed page belongs to the tab it opens from. */
export function useActiveTab(): LearnTab | null {
  const pathname = usePathname();
  const onboarding = useIsOnboarding();

  return onboarding ? null : getActiveTab(pathname);
}
