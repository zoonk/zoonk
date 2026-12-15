"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { BigQuantity, QUANTITY_UNIT_CLASS } from "@zoonk/ui/components/big-quantity";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { GainMeter } from "../_components/gain-meter";
import { useFormatShare } from "../_utils/percent";

type Preparation = NonNullable<MockResult["preparation"]>;

const PERCENT = 100;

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
    <span className="flex w-full flex-wrap items-baseline gap-x-3">
      <BigQuantity className={className ?? "text-6xl"}>
        {t({
          description: 'The exam preparation readout. {percent} is like "14%".',
          message: "{percent} study progress",
          values: { percent: formatShare(change.after) },
        })}
      </BigQuantity>
      {points !== 0 && (
        <span
          aria-hidden="true"
          className={
            points > 0
              ? "text-success-text flex items-center gap-1 text-base font-medium tabular-nums [&_svg]:size-4"
              : "text-muted-foreground flex items-center gap-1 text-base font-medium tabular-nums [&_svg]:size-4"
          }
        >
          {points > 0 ? <ArrowUpIcon /> : <ArrowDownIcon />}
          {format.number(Math.abs(points))}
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

/** Set as the readout's own unit, so the number arrives beside it and nothing moves. */
export function PreparationReadoutPending() {
  const t = useExtracted();

  return (
    <span className="text-readout block font-sans text-6xl">
      <span className={QUANTITY_UNIT_CLASS}>{t("Your preparation")}</span>
    </span>
  );
}

/** The meter's place while the settlement measures the preparation. */
export function PreparationMeterPending() {
  return <Skeleton className="h-2 w-full rounded-full" />;
}
