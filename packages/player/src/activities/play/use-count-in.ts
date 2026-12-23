"use client";

import { useEffect, useState } from "react";
import { type PlayTimeline } from "./play-timeline";

/** How many clicks of the count-in have sounded; null once the first note is due, or with no count. */
export function useCountIn(timeline: PlayTimeline | null): number | null {
  const [last, setLast] = useState<{ counted: number | null; of: PlayTimeline } | null>(null);

  useEffect(() => {
    if (!timeline) {
      return;
    }

    const wait = (at: number, counted: number | null) =>
      setTimeout(() => setLast({ counted, of: timeline }), at - performance.now());

    const timers = [
      ...timeline.clicks.map((click, index) => wait(click, index + 1)),
      wait(timeline.starts[timeline.from] ?? 0, null),
    ];

    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [timeline]);

  if (!timeline) {
    return null;
  }

  return last?.of === timeline ? last.counted : 0;
}
