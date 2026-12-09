"use client";

import { useExtracted } from "next-intl";

export function useShortDayRange() {
  const t = useExtracted();

  return ({ days, first, last }: { days: number; first: number; last: number }): string =>
    first === last
      ? t("Day {day, number} of {days, number}", { day: first, days })
      : t("Days {first, number} to {last, number} of {days, number}", { days, first, last });
}
