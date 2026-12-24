"use client";

import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";

/** Drawn without the page's address until the page is hydrated, so the frame streams no part of its own for it. */
export function PathPart({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  return useIsMounted() ? children : fallback;
}
