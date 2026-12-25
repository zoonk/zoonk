"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";
import { useCompanyOpening } from "./company-context";

/** About what a new server takes for each page. */
const TURN_MS = 600;

/** By then its server has answered enough to take Next's four at once. */
const NEW_FOR_MS = 10_000;

const turns = new Map<string, number>();

/** When links stop taking turns, by the page's own clock. Unknown until the server has said how old it is. */
let endsAt: number | undefined;

function canGoNow(): boolean {
  return endsAt !== undefined && performance.now() >= endsAt;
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
 * for four at once, so on a new server links take turns, and what somebody presses meanwhile finds
 * it free.
 */
export function usePrefetchTurn(href: string): boolean {
  const opening = useCompanyOpening();
  const [isMine, setIsMine] = useState(() => !opening || canGoNow());

  useEffect(() => {
    if (isMine || !opening) {
      return;
    }

    let isGone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const takeTurn = async () => {
      const { data: opened } = await safeAsync(async () => opening);
      const isServerNew = opened?.status === "open" && opened.isServerNew;
      endsAt ??= isServerNew ? performance.now() + NEW_FOR_MS : 0;

      if (isGone) {
        return;
      }

      const wait = canGoNow() ? 0 : getWait(href);

      if (wait === 0) {
        setIsMine(true);
        return;
      }

      timer = setTimeout(() => setIsMine(true), wait);
    };

    void takeTurn();

    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [href, isMine, opening]);

  return isMine;
}
