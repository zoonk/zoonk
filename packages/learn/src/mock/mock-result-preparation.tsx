"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted, useFormatter } from "next-intl";
import { GainMeter } from "../_components/gain-meter";
import { useFormatShare } from "../_utils/percent";

type Preparation = NonNullable<MockResult["preparation"]>;

const PERCENT = 100;

/** How prepared the learner is now, large, and how far this mock moved it, at the meter's end. */
export function PreparationReadout({
  change,
  className,
}: {
  change: Preparation;
  className?: string;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const formatShare = useFormatShare();
  const before = formatShare(change.before);
  const points = Math.round((change.after - change.before) * PERCENT);

  return (
    <span className="flex w-full items-end justify-between gap-4">
      <BigQuantity className={className ?? "text-6xl"}>
        {t({
          description: 'How prepared the learner is for the exam, like "18% prepared".',
          message: "{share} prepared",
          values: { share: formatShare(change.after) },
        })}
      </BigQuantity>
      {points !== 0 && (
        <span
          aria-hidden="true"
          className={
            points > 0
              ? "text-success-text pb-1 font-mono text-sm tabular-nums"
              : "text-muted-foreground pb-1 font-mono text-sm tabular-nums"
          }
        >
          {format.number(points, { signDisplay: "always" })}
        </span>
      )}
      <span className="sr-only">
        {change.after < change.before
          ? t("Down from {before}", { before })
          : t("Up from {before}", { before })}
      </span>
    </span>
  );
}

/** What the learner had, and what this mock added as the lighter part after it. */
export function PreparationMeter({ change }: { change: Preparation }) {
  return (
    <GainMeter
      before={Math.min(change.before, change.after)}
      className="w-full"
      gained={Math.max(0, change.after - change.before)}
      size="line"
    />
  );
}
