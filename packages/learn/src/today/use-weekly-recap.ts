"use client";

import { type WeekSummary } from "@zoonk/core/milestones/contract";
import { useEffect, useEffectEvent, useState } from "react";
import { useTodayScreen } from "./today-context";

export type WeeklyRecapState =
  | { recap: WeekSummary; status: "ready" }
  | { recap: null; status: "failed" | "loading" };

const LOADING: WeeklyRecapState = { recap: null, status: "loading" };

/** Read each time the week opens, never with Today. */
export function useWeeklyRecap({ enabled }: { enabled: boolean }) {
  const { readWeeklyRecap } = useTodayScreen().actions;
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
