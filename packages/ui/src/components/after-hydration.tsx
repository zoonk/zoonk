"use client";

import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";

/**
 * For a piece that draws nothing and only watches the page, such as its address. In a `Suspense` of its own it would
 * stream in as an empty part, usually the first one, and React shows nothing else for 300 ms after each part it shows.
 */
export function AfterHydration({ children }: { children: React.ReactNode }) {
  return useIsMounted() ? children : null;
}
