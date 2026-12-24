"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";

/** Keeps what someone opened the page with, however much more there is to say in its place since. */
export function KeepFirst({
  arriving,
  children,
}: {
  arriving: boolean;
  children: React.ReactNode;
}) {
  const first = useFirstValue(arriving ? { children } : null);
  return first ? first.children : children;
}
