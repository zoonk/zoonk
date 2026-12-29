"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatProgressShare } from "../_utils/percent";
import { GoalRing } from "./goal-ring";

/** The goal's one number, as a ring and a percent: its lessons done, or its language level's. */
export function GoalPercent({
  className,
  progress: { level, value },
}: {
  className?: string;
  progress: GoalNumber;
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
      {/* In a small phone's page bar the ring gives its room to the goal's name. */}
      <GoalRing
        className={level ? "@max-[23rem]/page-bar:hidden" : "@max-[22rem]/page-bar:hidden"}
        share={value}
        size="key"
      />
      <span aria-hidden="true">
        {level
          ? t({
              description:
                "Beside a language goal's name: how much of its current level is done, such as “A1 27%”.",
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
