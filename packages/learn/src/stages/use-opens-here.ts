"use client";

import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { type RefObject, useLayoutEffect, useRef } from "react";

/** The page's entry in the tab's history: a new visit has a new one, and going back returns to its own. */
function getHistoryEntry(): string | null {
  const { navigation } = globalThis as Partial<Pick<Window, "navigation">>;
  return navigation?.currentEntry?.key ?? null;
}

/**
 * Opens a long list at one of its rows, before the browser paints it: on each new visit, and when
 * `view` changes to other rows. Going back leaves the list where the learner left it. A page the
 * server drew is placed by the row's own `OpenPageHere` instead.
 */
export function useOpensHere<Row extends HTMLElement>(view: string | null): RefObject<Row | null> {
  const row = useRef<Row>(null);
  /** Whether the page's code was already running when the list first drew. */
  const isHydrated = useRef(useIsMounted());
  const opened = useRef<{ entry: string | null; view: string | null } | null>(null);

  useLayoutEffect(() => {
    const entry = getHistoryEntry();
    const last = opened.current;
    opened.current = { entry, view };

    // Without the Navigation API, every return to the page counts as a new visit.
    const isSameVisit = entry !== null && last?.entry === entry;
    const isPlaced = last ? isSameVisit && last.view === view : !isHydrated.current;

    if (isPlaced) {
      return;
    }

    // Before the browser paints, but after Next.js scrolls a page it navigated to, which happens in
    // a parent's layout effect later in this same commit.
    queueMicrotask(() => row.current?.scrollIntoView({ behavior: "instant", block: "start" }));
  }, [view]);

  return row;
}
