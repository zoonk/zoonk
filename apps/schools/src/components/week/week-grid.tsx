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
  const subjectName = readName({ language: locale, languages, name: track.subjectName });
  const hasClasses = new Set(tracks.map(({ classId }) => classId)).size > 1;
  const hasSubjects = new Set(tracks.map(({ subjectKey }) => subjectKey)).size > 1;

  return (
    <WeekClassCard
      isTarget={dragged !== null && takes({ from: dragged, to: shown })}
      name={[hasClasses && track.className, hasSubjects && shown.title && subjectName]
        .filter(Boolean)
        .join(" · ")}
      onDrag={(isOn) => onDrag(isOn && canMove(shown) ? shown : null)}
      onDrop={() => onDrop(shown)}
      onMove={() => onMove(shown)}
      shown={shown}
      subjectName={subjectName}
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
    /** What's over a day: the place's holiday, then what the school wrote on it. */
    listOver: ({ events, holiday }: Week["days"][number]): string[] => [
      ...(holiday ? [readName({ language: locale, languages, name: holiday })] : []),
      ...events,
    ],
    nameDay: (date: string) => formatIsoDate({ isoDate: date, locale, role: "weekday", today }),
    numberDay: (date: string) => parseIsoDay(date).getUTCDate(),
  };
}

/** A row for each time, and the last one for the classes nobody gave a time. */
export function listStarts(classes: readonly WeekClass[]): string[] {
  return [...new Set(classes.map(({ time }) => time.starts ?? ""))].toSorted((a, b) =>
    (a || "99").localeCompare(b || "99"),
  );
}

/** From a laptop up: a column for each day, a row for each time. */
export function WeekGrid(cards: WeekCards) {
  const locale = useAppLocale();
  const { classes, week } = cards;
  const { isToday, listOver, nameDay, numberDay } = useDayNames(week);

  const starts = listStarts(classes);
  // With no hour to say, the days take the whole width.
  const hasTimes = starts.some(Boolean);

  return (
    <div
      className="grid gap-2 max-lg:hidden"
      style={{
        gridTemplateColumns: `${hasTimes ? "3.25rem " : ""}repeat(${week.days.length}, minmax(0, 1fr))`,
      }}
    >
      {hasTimes && <span />}
      {week.days.map((day) => (
        <h2
          className={cn(
            "flex flex-col pb-1 text-sm font-medium",
            !isToday(day.date) && "text-muted-foreground",
          )}
          key={day.date}
        >
          <span
            aria-current={isToday(day.date) ? "date" : undefined}
            className="inline-block first-letter:uppercase"
          >
            {`${nameDay(day.date)} ${numberDay(day.date)}`}
          </span>
          {listOver(day).map((name) => (
            <span className="text-xs font-normal wrap-anywhere" key={name}>
              {name}
            </span>
          ))}
        </h2>
      ))}
      {starts.map((start) => (
        <div className="contents" key={start}>
          {hasTimes && (
            <span className="text-muted-foreground pt-3 font-mono text-xs tabular-nums">
              {start && formatClockTime({ locale, time: start })}
            </span>
          )}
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
