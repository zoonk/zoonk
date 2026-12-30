"use client";

import { type WeekSummary } from "@zoonk/core/milestones/contract";
import { useEffect, useEffectEvent, useState } from "react";

export type WeeklyRecapState =
  | { recap: WeekSummary; status: "ready" }
  | { recap: null; status: "failed" | "loading" };

const LOADING: WeeklyRecapState = { recap: null, status: "loading" };

/**
 * What the week adds up to so far; null when it couldn't be read. A company's site leaves it out,
 * since it counts everything the learner does on Zoonk.
 */
export type ReadWeeklyRecap = () => Promise<WeekSummary | null>;

/** Read each time the week opens, never with the page. */
export function useWeeklyRecap({
  enabled,
  readWeeklyRecap,
}: {
  enabled: boolean;
  readWeeklyRecap: ReadWeeklyRecap | undefined;
}) {
  const [state, setState] = useState<WeeklyRecapState>(LOADING);
  const offered = readWeeklyRecap !== undefined;
  const needed = enabled && offered && state.status === "loading";
  const read = useEffectEvent(async () => readWeeklyRecap?.().catch(() => null) ?? null);

  useEffect(() => {
    if (!needed) {
      return;
    }

    let current = true;

    void read().then((recap) => {
      if (current) {
        setState(recap ? { recap, status: "ready" } : { recap: null, status: "failed" });
      }
    });

    return () => {
      current = false;
    };
  }, [needed]);

  return { offered, retry: () => setState(LOADING), state };
}
