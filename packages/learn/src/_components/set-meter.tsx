"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type GoalNextStudy, countSetStops, getSetMeterParts } from "../session/set-stops";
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
 * The block as a meter with one part per stop: done filled, the next a ring that fills as it's
 * answered, later ones on the track. The day's review has no part, a skipped stop leaves the meter,
 * and a single lesson keeps room for the rest of its block.
 */
export function SetMeter({
  className,
  next,
}: {
  className?: string;
  next: Pick<GoalNextStudy, "block" | "nextKey">;
}) {
  const progressText = useSetProgressText();
  const parts = getSetMeterParts(next);

  if (next.block.title && parts.length < 2) {
    return <div className={cn("h-1.5", className)} />;
  }

  return <DayMeter className={className} label={progressText(next.block.stops)} parts={parts} />;
}
