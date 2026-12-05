import { cn } from "@zoonk/ui/lib/utils";
import { isInAnotherYear } from "@zoonk/utils/calendar-day";
import {
  formatIsoDate,
  formatWeekdayName,
  getIsoDateParts,
  isoDateToUtc,
} from "@zoonk/utils/date-format";

const SIZE = {
  page: {
    day: "text-[2.75rem] tracking-[-0.03em] py-1.5",
    month: "py-1.5 text-xs",
    root: "w-24 rounded-2xl",
    weekday: "pb-2.5 text-xs",
  },
  row: {
    day: "py-1 text-xl tracking-[-0.02em]",
    month: "text-2xs py-1",
    root: "w-14 rounded-xl",
    weekday: "text-2xs pb-1.5",
  },
} as const;

/**
 * A date a learner plans around, drawn as a calendar's leaf: the month on top, the day large, the
 * weekday under. `size="page"` is the leaf a screen leads with. `soon` rings it in amber, for the
 * day before. A screen reader gets the date in full. `isoDate` is a date alone ("2027-11-14"), so no
 * zone shifts it.
 */
export function DateLeaf({
  className,
  isoDate,
  locale,
  size = "row",
  soon = false,
  today = isoDate,
}: {
  className?: string;
  isoDate: string;
  locale: string;
  size?: keyof typeof SIZE;
  soon?: boolean;
  today?: string;
}) {
  const look = SIZE[size];
  const date = { isoDate, locale, today };
  const year = isInAnotherYear(date) ? formatIsoDate({ ...date, role: "year" }) : null;

  const day = getIsoDateParts({ ...date, role: "row" }).find((part) => part.type === "day");

  const weekday = formatWeekdayName({
    locale,
    weekday: isoDateToUtc(isoDate).getUTCDay(),
    width: "short",
  });

  return (
    <time
      className={cn(
        "bg-card flex shrink-0 flex-col overflow-hidden border text-center",
        soon ? "border-warning ring-warning/25 ring-3" : "border-border",
        look.root,
        className,
      )}
      data-slot="date-leaf"
      dateTime={isoDate}
    >
      <span className="sr-only">{formatIsoDate({ ...date, role: "sentence", weekday: true })}</span>
      <span
        aria-hidden="true"
        className={cn(
          "font-mono leading-none tracking-[0.06em] uppercase",
          soon ? "bg-warning/15 text-warning-text" : "bg-surface-3/60 text-muted-foreground",
          look.month,
        )}
      >
        {formatIsoDate({ ...date, role: "rowMonth", year: "never" })}
        {year && <span className="mt-0.5 block">{year}</span>}
      </span>
      <span
        aria-hidden="true"
        className={cn("text-foreground leading-none font-semibold tabular-nums", look.day)}
      >
        {day?.value}
      </span>
      <span aria-hidden="true" className={cn("text-muted-foreground leading-none", look.weekday)}>
        {weekday}
      </span>
    </time>
  );
}
