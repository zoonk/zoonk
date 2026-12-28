"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Where each kind of `ListDetailSplit` (learner-web) puts its detail beside the list, as its classes do. */
const SIDE_COLUMNS = {
  place: { needsSession: false, query: "(min-width: 64rem)" },
  tab: { needsSession: true, query: "(min-width: 80rem)" },
} as const;

/** Whether a detail has room beside its list; false on the server, which draws the list alone. */
export function useSideColumn(kind: keyof typeof SIDE_COLUMNS): boolean {
  const { needsSession, query } = SIDE_COLUMNS[kind];

  const subscribe = useCallback(
    (callback: () => void) => {
      const media = globalThis.matchMedia(query);
      media.addEventListener("change", callback);
      return () => media.removeEventListener("change", callback);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () =>
      globalThis.matchMedia(query).matches &&
      (!needsSession || Object.hasOwn(document.documentElement.dataset, "signedIn")),
    () => false,
  );
}
