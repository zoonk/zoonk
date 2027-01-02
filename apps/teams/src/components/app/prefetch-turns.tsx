"use client";

import { createContext, use, useEffect, useMemo, useState } from "react";

/** About what a new server takes for each page. */
const TURN_MS = 600;

/** The menu is drawn a moment before the page's own links, which go first. */
const GATHER_MS = 100;

/** By then its server has answered enough to take Next's four at once. */
const NEW_FOR_MS = 10_000;

type Place = { goesFirst: boolean; isServerNew: boolean };
type Waiting = { goes: Set<() => void>; goesFirst: boolean };

const PlaceInLine = createContext<Place>({ goesFirst: false, isServerNew: false });

const line = new Map<string, Waiting>();
let isMoving = false;

function callNext() {
  const [href, next] = [...line].find(([, { goesFirst }]) => goesFirst) ?? [...line][0] ?? [];

  if (!href || !next) {
    isMoving = false;
    return;
  }

  line.delete(href);
  next.goes.forEach((go) => go());
  setTimeout(callNext, TURN_MS);
}

/** A phone's hidden sidebar links to the pages its tabs do, and Next loads each once. */
function joinLine({ go, goesFirst, href }: { go: () => void; goesFirst: boolean; href: string }) {
  const waiting = line.get(href) ?? { goes: new Set(), goesFirst };
  waiting.goes.add(go);
  line.set(href, waiting);

  if (!isMoving) {
    isMoving = true;
    setTimeout(callNext, GATHER_MS);
  }

  return () => {
    waiting.goes.delete(go);

    if (waiting.goes.size === 0 && line.get(href) === waiting) {
      line.delete(href);
    }
  };
}

/**
 * Has the links inside load their pages ahead one after the other when the server is new. Vercel
 * gives a new server about two requests at a time and starts another for the third, which then
 * takes as long as the first visit did. Next asks for four at once, which left no room for what
 * somebody pressed. Goes only around what's drawn once the server has answered.
 */
export function PrefetchTurns({
  children,
  goesFirst = false,
  isServerNew,
}: {
  children: React.ReactNode;
  goesFirst?: boolean;
  isServerNew: boolean;
}) {
  const place = useMemo(() => ({ goesFirst, isServerNew }), [goesFirst, isServerNew]);
  return <PlaceInLine value={place}>{children}</PlaceInLine>;
}

export function usePrefetchTurn(href: string, { isHere }: { isHere: boolean }): boolean {
  const { goesFirst, isServerNew } = use(PlaceInLine);

  const [isMine, setIsMine] = useState(
    () => !isServerNew || isHere || performance.now() > NEW_FOR_MS,
  );

  useEffect(
    () => (isMine ? undefined : joinLine({ go: () => setIsMine(true), goesFirst, href })),
    [goesFirst, href, isMine],
  );

  return isMine;
}
