"use client";

import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useMoney } from "./use-money";

/** A company's month starts on the day it paid, not on the 1st. */
export function MonthTotal({
  cents,
  currency,
  startsOn,
}: {
  cents: number;
  currency: string;
  startsOn: Date | null;
}) {
  const t = useExtracted();
  const money = useMoney(currency);
  const day = useFormatIsoDate();

  return (
    <div className="flex flex-col gap-1">
      <BigQuantity>{money(cents)}</BigQuantity>
      {startsOn && (
        <span className="text-muted-foreground text-sm">
          {t("since {date}", { date: day(toIsoDay(startsOn)) })}
        </span>
      )}
    </div>
  );
}
