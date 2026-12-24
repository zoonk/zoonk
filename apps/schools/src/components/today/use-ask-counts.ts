"use client";

import { safeAsync } from "@zoonk/utils/error";
import { use, useEffect, useEffectEvent, useState } from "react";
import { countAsksAction } from "../safety/talk-actions";

const LOOK_AGAIN_MS = 60_000;

/** How many students wait for this person at a school. It names nobody. */
export type AskCount = { schoolId: string; waiting: number };

const NOBODY: AskCount[] = [];

/** Looked at again every minute the page is on screen, since a child is waiting. */
export function useAskCounts(asks: Promise<AskCount[]> | null): AskCount[] {
  const first = asks ? use(asks) : NOBODY;
  const [counts, setCounts] = useState(first);

  const look = useEffectEvent(async () => {
    if (first.length > 0 && document.visibilityState === "visible") {
      const { data } = await safeAsync(() =>
        Promise.all(
          first.map(async ({ schoolId }) => ({
            schoolId,
            waiting: await countAsksAction(schoolId),
          })),
        ),
      );

      setCounts((earlier) => data ?? earlier);
    }
  });

  useEffect(() => {
    const timer = globalThis.setInterval(() => void look(), LOOK_AGAIN_MS);
    return () => globalThis.clearInterval(timer);
  }, []);

  return counts;
}
