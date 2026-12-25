"use client";

import { useMediaQuery } from "@zoonk/ui/hooks/use-media-query";

/** Whether a detail has room beside its list; false on the server, which draws the list alone. */
export function useSideColumn(): boolean {
  const isWide = useMediaQuery("(min-width: 80rem)");
  return isWide && Object.hasOwn(document.documentElement.dataset, "signedIn");
}
