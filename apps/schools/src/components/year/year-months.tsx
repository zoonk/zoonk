"use client";

import { getFirstWeekday } from "@/lib/first-weekday";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { isoDateToUtc } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type YearCalendar } from "./year-view";

type Day = YearCalendar["days"][number];

const CELL_CLASS: Record<Day["kind"], string> = {
  class: "bg-success/35",
  holiday: "bg-foreground",
  "make-up": "bg-success",
  "no-class": "bg-foreground",
  weekend: "bg-muted",
};

const MONTH_LENGTH = "YYYY-MM".length;

const hasClass = ({ kind }: Day) => kind === "class" || kind === "make-up";

function Swatch({ kind }: { kind: Day["kind"] }) {
  return <span className={cn("forced-fill rounded-meter size-3 shrink-0", CELL_CLASS[kind])} />;
}

/** What each square means. A day that makes up for another is told only in a year that has one. */
export function MonthsLegend({ days }: { days: readonly Day[] }) {
  const t = useExtracted();
  const hasMadeUp = days.some(({ kind }) => kind === "make-up");

  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      <span className="flex items-center gap-2">
        <Swatch kind="class" />
        {t({ description: "A day of the school year with classes.", message: "School day" })}
      </span>
      {hasMadeUp && (
        <span className="flex items-center gap-2">
          <Swatch kind="make-up" />
          {t({
            description: "A day with classes that makes up for one the school lost.",
            message: "Made up",
          })}
        </span>
      )}
      <span className="flex items-center gap-2">
        <Swatch kind="no-class" />
        {t("No class")}
      </span>
    </div>
  );
}

function Month({
  days,
  firstWeekday,
  month,
}: {
  days: readonly Day[];
  firstWeekday: number;
  month: string;
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const [first] = days;
  const start = first ? isoDateToUtc(first.date).getUTCDay() : 0;
  const empty = (start - firstWeekday + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  const name = formatDate(`${month}-01`, "rowMonth", { year: "never" });
  const taught = days.filter((day) => hasClass(day)).length;

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-sm font-medium">{name}</h3>
      <span className="sr-only">
        {t(
          "{days, plural, =0 {No days with class} one {# day with class} other {# days with class}}",
          { days: taught },
        )}
      </span>
      <span aria-hidden="true" className="grid w-fit grid-cols-7 gap-1">
        {Array.from({ length: empty }, (_, index) => (
          <span key={index} />
        ))}
        {days.map(({ date, kind }) => (
          <span
            className={cn("forced-fill size-4 rounded-[4px]", CELL_CLASS[kind])}
            data-kind={kind}
            key={date}
          />
        ))}
      </span>
    </div>
  );
}

/** A year of small squares, one a day. The days without class are listed by name under it. */
export function YearMonths({ days }: { days: readonly Day[] }) {
  const firstWeekday = getFirstWeekday(useAppLocale());
  const months = [...Map.groupBy(days, ({ date }) => date.slice(0, MONTH_LENGTH))];

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-6 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
      {months.map(([month, inMonth]) => (
        <Month days={inMonth} firstWeekday={firstWeekday} key={month} month={month} />
      ))}
    </div>
  );
}
