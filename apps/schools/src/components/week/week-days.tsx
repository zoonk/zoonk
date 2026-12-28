"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { formatClockTime } from "@zoonk/utils/date-format";
import { WeekCard, type WeekCards, useDayNames } from "./week-grid";
import { toPlaceKey } from "./week-parts";

/** On a phone and a tablet: the same week as a list, day by day. */
export function WeekDays(cards: WeekCards) {
  const locale = useAppLocale();
  const { classes, week } = cards;
  const { isToday, listOver, nameDay, numberDay } = useDayNames(week);
  const hasTimes = classes.some(({ time }) => time.starts !== null);

  return (
    <ol className="flex flex-col gap-7 lg:hidden">
      {week.days
        .map((day) => ({ date: day.date, over: listOver(day) }))
        .filter(
          ({ date, over }) => over.length > 0 || classes.some(({ time }) => time.day === date),
        )
        .map(({ date, over }) => (
          <li className="flex flex-col gap-2" key={date}>
            <h2 className={cn("text-sm font-medium", !isToday(date) && "text-muted-foreground")}>
              <span
                aria-current={isToday(date) ? "date" : undefined}
                className="inline-block first-letter:uppercase"
              >
                {`${nameDay(date)} ${numberDay(date)}`}
              </span>
              {over.length > 0 && <span className="font-normal">{` · ${over.join(" · ")}`}</span>}
            </h2>
            <ul className="flex flex-col gap-2">
              {classes
                .filter(({ time }) => time.day === date)
                .toSorted((a, b) => (a.time.starts ?? "99").localeCompare(b.time.starts ?? "99"))
                .map((shown) => (
                  <li
                    className={cn(
                      "grid items-start [&_.min-h-24]:min-h-16",
                      hasTimes && "grid-cols-[3.25rem_minmax(0,1fr)]",
                    )}
                    key={toPlaceKey(shown)}
                  >
                    {hasTimes && (
                      <span className="text-muted-foreground pt-3 pr-2 font-mono text-xs tabular-nums">
                        {shown.time.starts && formatClockTime({ locale, time: shown.time.starts })}
                      </span>
                    )}
                    <WeekCard cards={cards} shown={shown} />
                  </li>
                ))}
            </ul>
          </li>
        ))}
    </ol>
  );
}
