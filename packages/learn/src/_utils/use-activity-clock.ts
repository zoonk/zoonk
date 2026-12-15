"use client";

import { useEffect, useMemo } from "react";
import { createActivityClock } from "./activity-clock";

const MAX_ANSWER_MS = 3_600_000;

export function useActivityClock({
  maxMs,
  startOnMount,
}: {
  maxMs: number;
  startOnMount: boolean;
}) {
  const clock = useMemo(() => createActivityClock(maxMs), [maxMs]);

  useEffect(() => {
    const onVisibility = () =>
      document.visibilityState === "hidden" ? clock.hidden() : clock.visible();

    if (startOnMount) {
      clock.start({ visible: document.visibilityState === "visible" });
    }

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", clock.hidden);
    window.addEventListener("pageshow", onVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", clock.hidden);
      window.removeEventListener("pageshow", onVisibility);
      clock.hidden();
    };
  }, [clock, startOnMount]);

  return {
    durationMs: clock.durationMs,
    reset: clock.reset,
    start: () => clock.start({ visible: document.visibilityState === "visible" }),
  };
}

export function useQuestionClock() {
  const clock = useActivityClock({ maxMs: MAX_ANSWER_MS, startOnMount: true });

  return {
    durationMs: clock.durationMs,
    restart: () => {
      clock.reset();
      clock.start();
    },
  };
}
