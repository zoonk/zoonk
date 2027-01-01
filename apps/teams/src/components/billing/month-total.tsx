"use client";

import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useMoney } from "./use-money";

/** A company's month starts on the day it paid, which is said when that isn't the 1st. */
export function MonthTotal({
  cents,
  currency,
  isQuiet = false,
  startsOn,
}: {
  cents: number;
  currency: string;
  /** Another amount on the page is the one to read. */
  isQuiet?: boolean;
  startsOn: Date | null;
}) {
  const t = useExtracted();
  const money = useMoney(currency);
  const day = useFormatIsoDate();

  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      {isQuiet ? (
        <span className="font-semibold tabular-nums">{money(cents)}</span>
      ) : (
        <BigQuantity>{money(cents)}</BigQuantity>
      )}
      <span className="text-muted-foreground">
        {startsOn && startsOn.getUTCDate() !== 1
          ? t("since {date}", { date: day(toIsoDay(startsOn)) })
          : t({
              description: "Beside a large amount of money: what a company spent since the 1st.",
              message: "this month",
            })}
      </span>
    </p>
  );
}
