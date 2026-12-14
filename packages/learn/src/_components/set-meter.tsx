"use client";

import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type GoalNextSet, countSetStops, getSetMeterParts } from "../session/set-stops";
import { DayMeter } from "../today/day-segments";

export function useSetProgressText() {
  const t = useExtracted();

  return (stops: readonly Pick<GoalStop, "status">[]): string => {
    const { done, total } = countSetStops(stops);

    return t({
      description:
        "[session-progress] Read aloud for a meter or a line of study steps: how many of them are done, such as “1 of 4 done”.",
      message:
        "{done, plural, =0 {# of {total, number} done} one {# of {total, number} done} other {# of {total, number} done}}",
      values: { done, total },
    });
  };
}

/**
 * The set as a meter with one part per stop: done filled, the next a ring that fills as it's
 * answered, later ones on the track. The day's review has no part, a skipped stop leaves the meter,
 * and a single lesson keeps room for the rest of its set.
 */
export function SetMeter({
  className,
  next,
}: {
  className?: string;
  next: Pick<GoalNextSet, "nextKey" | "set">;
}) {
  const progressText = useSetProgressText();
  const parts = getSetMeterParts(next);

  if (next.set.title && parts.length < 2) {
    return <div className={cn("h-1.5", className)} />;
  }

  return <DayMeter className={className} label={progressText(next.set.stops)} parts={parts} />;
}
