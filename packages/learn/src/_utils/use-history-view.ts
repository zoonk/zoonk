"use client";

import { useId, useSyncExternalStore } from "react";

/** Marks the history entry a view pushed, so the browser's own Back and Forward open and close it. */
const VIEW_KEY = "zoonkView";

function isOwnEntry(entryId: string): boolean {
  const state: unknown = globalThis.history.state;

  return (
    typeof state === "object" && state !== null && VIEW_KEY in state && state[VIEW_KEY] === entryId
  );
}

const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  globalThis.addEventListener("popstate", onChange);

  return () => {
    listeners.delete(onChange);
    globalThis.removeEventListener("popstate", onChange);
  };
}

/** A view a screen shows over its own content, on an entry of its own in the browser's history. */
export function useHistoryView(): { hide: () => void; show: () => void; shown: boolean } {
  const entryId = useId();

  const shown = useSyncExternalStore(
    subscribe,
    () => isOwnEntry(entryId),
    () => false,
  );

  return {
    hide: () => globalThis.history.back(),
    show: () => {
      globalThis.history.pushState({ ...globalThis.history.state, [VIEW_KEY]: entryId }, "");

      // Pushing fires no popstate.
      for (const onChange of listeners) {
        onChange();
      }
    },
    shown,
  };
}
