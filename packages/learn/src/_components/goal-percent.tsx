"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatProgressShare } from "../_utils/percent";
import { ProgressRing } from "./progress-ring";

const RING_STROKE = 15;

/** The goal's one number, in words: its lessons done, or its language level's. */
export function GoalPercentText({
  className,
  progress: { level, value },
  style,
}: {
  className?: string;
  progress: GoalNumber;
  style?: React.CSSProperties;
}) {
  const t = useExtracted();
  const percent = useFormatProgressShare()(value);

  return (
    <span
      className={cn("text-success-text font-semibold whitespace-nowrap tabular-nums", className)}
      data-slot="goal-percent"
      style={style}
    >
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

/** The number where no road draws it: with a ring. */
export function GoalPercent({ className, progress }: { className?: string; progress: GoalNumber }) {
  return (
    <span className={cn("text-success-text flex shrink-0 items-center gap-1", className)}>
      <ProgressRing className="size-3.5" share={progress.value} strokeWidth={RING_STROKE} />
      <GoalPercentText progress={progress} />
    </span>
  );
}
