"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { GainMeter } from "../_components/gain-meter";
import { useFormatShare } from "../_utils/percent";

type Preparation = NonNullable<MockResult["preparation"]>;

export function PreparationReadout({
  change,
  isNamed = false,
}: {
  change: Preparation;
  /** Its section's title already says what it is, so the number stands alone. */
  isNamed?: boolean;
}) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const before = formatShare(change.before);
  const after = formatShare(change.after);
  const moved = before !== after;

  return (
    <span className="flex w-full flex-wrap items-baseline gap-x-3">
      {moved && (
        <span className="text-muted-foreground text-sm tabular-nums">
          <span aria-hidden="true">
            {before}
            {" →"}
          </span>
          <span className="sr-only">
            {change.after < change.before
              ? t("Down from {before}", { before })
              : t("Up from {before}", { before })}
          </span>
        </span>
      )}
      <BigQuantity>
        {isNamed
          ? after
          : t({
              description:
                'How ready the learner is for their exam, in the words of "Your preparation". {percent} is like "14%".',
              message: "{percent} prepared",
              values: { percent: after },
            })}
      </BigQuantity>
    </span>
  );
}

export function PreparationMeter({ change }: { change: Preparation }) {
  return (
    <GainMeter
      before={Math.min(change.before, change.after)}
      className="w-full"
      gained={Math.max(0, change.after - change.before)}
    />
  );
}
