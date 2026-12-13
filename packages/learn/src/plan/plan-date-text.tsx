"use client";

import { useFormatIsoDate } from "../_utils/iso-date";

type DatePrecision = "day" | "month" | "year";

const PRECISION_ROLES = { day: "row", month: "rowMonth", year: "year" } as const;

/** A date on the plan: a row's day, or its month or year when the plan only knows that much. */
export function useFormatPlanDate() {
  const formatDate = useFormatIsoDate();

  return (
    isoDate: string,
    { precision = "day", weekday = false }: { precision?: DatePrecision; weekday?: boolean } = {},
  ): string =>
    formatDate(isoDate, PRECISION_ROLES[precision], {
      weekday,
      ...(precision === "month" && { year: "always" as const }),
    });
}
