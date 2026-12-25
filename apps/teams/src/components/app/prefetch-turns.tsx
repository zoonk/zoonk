"use client";

import { createContext, use, useEffect, useState } from "react";

/** About what a new server takes for each page. */
const TURN_MS = 600;

/** By then its server has answered enough to take Next's four at once. */
const NEW_FOR_MS = 10_000;

const IsServerNew = createContext(false);

const turns = new Map<string, number>();

/** A phone's hidden sidebar links to the pages its tabs do, and Next loads each once. */
function getWait(href: string): number {
  const now = performance.now();
  const at = turns.get(href) ?? Math.max(now, ...[...turns.values()].map((turn) => turn + TURN_MS));
  turns.set(href, at);
  return Math.max(0, at - now);
}

/**
 * Has the links inside load their pages ahead one after the other when the server is new. Vercel
 * gives a new server about two requests at a time and starts another for the third, which then
 * takes as long as the first visit did. Next asks for four at once, which left no room for what
 * somebody pressed. Goes only around what's drawn once the server has answered.
 */
export function PrefetchTurns({
  children,
  isServerNew,
}: {
  children: React.ReactNode;
  isServerNew: boolean;
}) {
  return <IsServerNew value={isServerNew}>{children}</IsServerNew>;
}

export function usePrefetchTurn(href: string): boolean {
  const isServerNew = use(IsServerNew);
  const [isMine, setIsMine] = useState(() => !isServerNew || performance.now() > NEW_FOR_MS);

  useEffect(() => {
    if (isMine) {
      return;
    }

    const timer = setTimeout(() => setIsMine(true), getWait(href));
    return () => clearTimeout(timer);
  }, [href, isMine]);

  return isMine;
}
