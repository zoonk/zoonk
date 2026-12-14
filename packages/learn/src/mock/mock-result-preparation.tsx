"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { GainMeter } from "../_components/gain-meter";
import { useFormatShare } from "../_utils/percent";

type Preparation = NonNullable<MockResult["preparation"]>;

export function PreparationReadout({
  change,
  className,
}: {
  change: Preparation;
  className?: string;
}) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const before = formatShare(change.before);

  return (
    <span className="flex w-full flex-wrap items-baseline gap-x-3">
      <BigQuantity className={className ?? "text-6xl"}>
        {t({
          description: 'The exam preparation readout. {percent} is like "14%".',
          message: "{percent} study progress",
          values: { percent: formatShare(change.after) },
        })}
      </BigQuantity>
      <span className="text-muted-foreground text-sm tabular-nums">
        {change.after < change.before
          ? t("Down from {before}", { before })
          : t("Up from {before}", { before })}
      </span>
    </span>
  );
}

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
