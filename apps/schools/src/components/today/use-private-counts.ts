"use client";

import { safeAsync } from "@zoonk/utils/error";
import { use, useEffect, useEffectEvent, useState } from "react";
import { countAsksAction } from "../safety/talk-actions";

const LOOK_AGAIN_MS = 60_000;

/** What waits for this person at a school and is never kept: who asked for them, and the week's talk. It names nobody. */
export type PrivateCount = { asks: number; schoolId: string; talks: number };

const NOBODY: PrivateCount[] = [];

/** Who asked is looked at again every minute the page is on screen, since a child is waiting. */
export function usePrivateCounts(counts: Promise<PrivateCount[]> | null): PrivateCount[] {
  const first = counts ? use(counts) : NOBODY;
  const [latest, setLatest] = useState(first);

  const look = useEffectEvent(async () => {
    if (first.length > 0 && document.visibilityState === "visible") {
      const { data } = await safeAsync(() =>
        Promise.all(
          first.map(async ({ schoolId, talks }) => ({
            asks: await countAsksAction(schoolId),
            schoolId,
            talks,
          })),
        ),
      );

      setLatest((earlier) => data ?? earlier);
    }
  });

  useEffect(() => {
    const timer = globalThis.setInterval(() => void look(), LOOK_AGAIN_MS);
    return () => globalThis.clearInterval(timer);
  }, []);

  return latest;
}
