"use client";

import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";

/** Links come from the browser's own origin, so a preview's point at the preview; the server has none. */
export function useBrowserOrigin(): string | null {
  return useBrowserValue(
    () => globalThis.location.origin,
    () => null,
  );
}
