"use client";

import { useEffect, useState } from "react";

/** A running server answers a page well within this, so one that took longer had just started. */
const NEW_SERVER_MS = 1000;

/** About what a new server takes for each page. */
const TURN_MS = 600;

/** By then its server has answered enough to take the usual four at once. */
const NEW_FOR_MS = 10_000;

const turns = new Map<string, number>();

function isServerNew(): boolean {
  const [page] = performance.getEntriesByType("navigation");

  return (
    page instanceof PerformanceNavigationTiming &&
    page.responseEnd - page.requestStart > NEW_SERVER_MS &&
    performance.now() - page.responseEnd < NEW_FOR_MS
  );
}

function hasTurn(): boolean {
  return typeof document !== "undefined" && document.readyState !== "loading" && !isServerNew();
}

/** A phone's hidden sidebar links to the pages its tabs do, and Next loads each once. */
function getWait(href: string): number {
  const now = performance.now();
  const at = turns.get(href) ?? Math.max(now, ...[...turns.values()].map((turn) => turn + TURN_MS));
  turns.set(href, at);
  return Math.max(0, at - now);
}

/**
 * Whether a link may load its whole page ahead. Vercel gives a new server about two requests at a
 * time and starts another for the third, which then takes as long as the first visit did. Next asks
 * for four at once, so after a slow page its links take turns, and what a person presses meanwhile
 * finds the server free.
 */
export function usePrefetchTurn(href: string): boolean {
  const [isMine, setIsMine] = useState(hasTurn);

  useEffect(() => {
    if (isMine) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    const wait = () => {
      timer = setTimeout(() => setIsMine(true), isServerNew() ? getWait(href) : 0);
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", wait, { once: true });
    } else {
      wait();
    }

    return () => {
      document.removeEventListener("DOMContentLoaded", wait);
      clearTimeout(timer);
    };
  }, [href, isMine]);

  return isMine;
}
