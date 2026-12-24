"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type Week, type WeekClass } from "@zoonk/core/schools/teaching/get-week";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { formatClockTime, formatIsoDate } from "@zoonk/utils/date-format";
import { WeekClassCard } from "./week-class";
import { canMove, takes, toPlaceKey } from "./week-parts";

export type WeekCards = {
  classes: readonly WeekClass[];
  /** What's being dragged now. */
  dragged: WeekClass | null;
  onDrag: (shown: WeekClass | null) => void;
  onDrop: (to: WeekClass) => void;
  onMove: (shown: WeekClass) => void;
  tracks: Week["tracks"];
  week: Pick<Week, "days" | "schools">;
};

export function WeekCard({
  cards: { dragged, onDrag, onDrop, onMove, tracks, week },
  shown,
  when,
}: {
  cards: WeekCards;
  shown: WeekClass;
  /** Its day and time in words, where only its place on the screen says them. */
  when?: string;
}) {
  const locale = useAppLocale();
  const track = tracks[shown.track];

  if (!track) {
    return null;
  }

  const { languages = [] } = week.schools.find(({ id }) => id === track.schoolId) ?? {};

  return (
    <WeekClassCard
      isTarget={dragged !== null && takes({ from: dragged, to: shown })}
      onDrag={(isOn) => onDrag(isOn && canMove(shown) ? shown : null)}
      onDrop={() => onDrop(shown)}
      onMove={() => onMove(shown)}
      shown={shown}
      subjectName={readName({ language: locale, languages, name: track.subjectName })}
      track={track}
      when={when}
    />
  );
}

export function useDayNames({ schools }: Pick<Week, "schools">) {
  const locale = useAppLocale();
  const languages = schools[0]?.languages ?? [];
  const today = schools[0]?.today ?? "";

  return {
    isToday: (date: string) => date === today,
    nameDay: (date: string) => formatIsoDate({ isoDate: date, locale, role: "weekday", today }),
    nameHoliday: (holiday: Week["days"][number]["holiday"]) =>
      holiday && readName({ language: locale, languages, name: holiday }),
    numberDay: (date: string) => parseIsoDay(date).getUTCDate(),
  };
}

/** From a laptop up: a column for each day, a row for each time. */
export function WeekGrid(cards: WeekCards) {
  const locale = useAppLocale();
  const { classes, week } = cards;
  const { isToday, nameDay, nameHoliday, numberDay } = useDayNames(week);

  const starts = [...new Set(classes.map(({ time }) => time.starts ?? ""))].toSorted((a, b) =>
    (a || "99").localeCompare(b || "99"),
  );

  return (
    <div
      className="grid gap-2 max-lg:hidden"
      style={{ gridTemplateColumns: `3.25rem repeat(${week.days.length}, minmax(0, 1fr))` }}
    >
      <span />
      {week.days.map(({ date, holiday }) => (
        <h2
          className={cn(
            "flex flex-col pb-1 text-sm font-medium",
            !isToday(date) && "text-muted-foreground",
          )}
          key={date}
        >
          <span
            aria-current={isToday(date) ? "date" : undefined}
            className="inline-block first-letter:uppercase"
          >
            {`${nameDay(date)} ${numberDay(date)}`}
          </span>
          {holiday && <span className="text-xs font-normal">{nameHoliday(holiday)}</span>}
        </h2>
      ))}
      {starts.map((start) => (
        <div className="contents" key={start}>
          <span className="text-muted-foreground pt-3 font-mono text-xs tabular-nums">
            {start && formatClockTime({ locale, time: start })}
          </span>
          {week.days.map(({ date }) => (
            <div className="flex flex-col gap-2" key={date}>
              {classes
                .filter(({ time }) => time.day === date && (time.starts ?? "") === start)
                .map((shown) => (
                  <WeekCard
                    cards={cards}
                    key={toPlaceKey(shown)}
                    shown={shown}
                    when={[nameDay(date), start && formatClockTime({ locale, time: start })].join(
                      " ",
                    )}
                  />
                ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
