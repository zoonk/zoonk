"use client";

import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { useMoney } from "./use-money";

/** The number a page about money opens with. A company's month starts on the day it paid, not on the 1st. */
export function MonthTotal({
  cents,
  currency,
  startsAt,
}: {
  cents: number;
  currency: string;
  startsAt: Date | null;
}) {
  const t = useExtracted();
  const money = useMoney(currency);
  const day = useFormatMomentDate();

  return (
    <div className="flex flex-col gap-1">
      <BigQuantity>{money(cents)}</BigQuantity>
      {startsAt && (
        <span className="text-muted-foreground text-sm">
          {t("since {date}", { date: day(startsAt) })}
        </span>
      )}
    </div>
  );
}
