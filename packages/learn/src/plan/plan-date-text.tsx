"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { daysBetween, useFormatIsoDate } from "../_utils/iso-date";
import { type DatePrecision } from "../journey/phase-dates";

/** Kept whole on its line, unless it's wider than the whole line. */
const PLAN_DATE_CLASS = "inline-block whitespace-nowrap tabular-nums";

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

/**
 * A date standing alone as a value (an axis date, a row's trailing date) takes the data face;
 * `inWords`, inside a phrase such as "Next Dec 13", it takes the words' face, so the phrase reads in
 * one.
 */
export function PlanDateText({
  className,
  estimate = false,
  inWords = false,
  isoDate,
  precision = "day",
}: {
  className?: string;
  estimate?: boolean;
  inWords?: boolean;
  isoDate: string;
  precision?: DatePrecision;
}) {
  const t = useExtracted();
  const formatPlanDate = useFormatPlanDate();
  const date = formatPlanDate(isoDate, { precision });
  const dateClass = cn(PLAN_DATE_CLASS, !inWords && "font-mono", className);

  if (!estimate) {
    return (
      <span className={dateClass} data-slot="plan-date">
        {date}
      </span>
    );
  }

  return (
    <span className={dateClass} data-slot="plan-date">
      <span aria-hidden="true">{date}</span>
      <span className="sr-only">
        {t({
          description:
            'In the month form, {date} is a month, like "May 2027"; in the year form, a year, like "2031"; otherwise a day, like "May 5".',
          message:
            "{dateKind, select, month {About {date}} year {About {date}} other {About {date}}}",
          values: { date, dateKind: precision },
        })}
      </span>
    </span>
  );
}

/** A day the plan holds soon: "Today" and "Tomorrow" in words, a row's date after that. */
export function NearPlanDate({
  className,
  inWords = false,
  isoDate,
  today,
}: {
  className?: string;
  inWords?: boolean;
  isoDate: string;
  today: string;
}) {
  const t = useExtracted();
  const offset = daysBetween(today, isoDate);

  if (offset > 1) {
    return <PlanDateText className={className} inWords={inWords} isoDate={isoDate} />;
  }

  return (
    <span className={cn(PLAN_DATE_CLASS, className)} data-slot="plan-date">
      {offset === 1 ? t("Tomorrow") : t("Today")}
    </span>
  );
}
