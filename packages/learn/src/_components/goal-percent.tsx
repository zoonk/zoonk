"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatProgressShare } from "../_utils/percent";
import { ProgressRing } from "./progress-ring";

const RING_STROKE = 15;

/** The goal's one number, as a ring and a percent: its lessons done, or its language level's. */
export function GoalPercent({
  className,
  progress: { level, value },
  ringClassName,
}: {
  className?: string;
  progress: GoalNumber;
  ringClassName?: string;
}) {
  const t = useExtracted();
  const percent = useFormatProgressShare()(value);

  return (
    <span
      className={cn(
        "text-success-text flex shrink-0 items-center gap-1 font-semibold tabular-nums",
        className,
      )}
      data-slot="goal-percent"
    >
      <ProgressRing
        className={cn("size-3.5", ringClassName)}
        share={value}
        strokeWidth={RING_STROKE}
      />
      <span aria-hidden="true">
        {level
          ? t({
              description:
                "[joined-parts] Beside a language goal's name: how much of its current level is done, such as “A1 27%”.",
              message: "{level} {percent}",
              values: { level, percent },
            })
          : percent}
      </span>
      <span className="sr-only">
        {level
          ? t({
              description:
                "Read aloud for how much of a language plan's level is done, such as “27% of A1 done”.",
              message: "{percent} of {level} done",
              values: { level, percent },
            })
          : t({
              description: 'How much of the plan is done. {percent} is like "3%".',
              message: "{percent} done",
              values: { percent },
            })}
      </span>
    </span>
  );
}
