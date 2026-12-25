"use client";

import { useMediaQuery } from "@zoonk/ui/hooks/use-media-query";

export function useReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
