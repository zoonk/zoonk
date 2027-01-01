"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type Week, type WeekClass } from "@zoonk/core/schools/teaching/get-week";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { formatClockTime, formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { WeekClassCell } from "./week-class";
import { canMove, takes, toPlaceKey } from "./week-parts";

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
    shortDay: (date: string) =>
      formatWeekdayName({ locale, weekday: parseIsoDay(date).getUTCDay(), width: "short" }),
  };
}

/** A row for each time, and the last one for the classes nobody gave a time. */
export function listStarts(classes: readonly WeekClass[]): string[] {
  return [...new Set(classes.map(({ time }) => time.starts ?? ""))].toSorted((a, b) =>
    (a || "99").localeCompare(b || "99"),
  );
}

/** The days across and the hours down, whole on a phone too, where a class is its picture and its letters. */
export function WeekGrid({
  dragged,
  onDrag,
  onDrop,
  onMove,
  week,
}: {
  /** What's being dragged now. */
  dragged: WeekClass | null;
  onDrag: (shown: WeekClass | null) => void;
  onDrop: (to: WeekClass) => void;
  /** Set while classes are being moved, and called with the one that's pressed. */
  onMove: ((shown: WeekClass) => void) | null;
  week: Pick<Week, "classes" | "days" | "schools" | "tracks">;
}) {
  const locale = useAppLocale();
  const { classes, days, schools, tracks } = week;
  const { isToday, listOver, nameDay, numberDay, shortDay } = useDayNames(week);
  const starts = listStarts(classes);
  // With no hour to say, the days take the whole width.
  const hasTimes = starts.some(Boolean);
  const hasClasses = new Set(tracks.map(({ classId }) => classId)).size > 1;

  const drawCell = (shown: WeekClass, start: string) => {
    const track = tracks[shown.track];

    if (!track) {
      return null;
    }

    const school = schools.find(({ id }) => id === track.schoolId);
    const languages = school?.languages ?? [];
    const subjectName = readName({ language: locale, languages, name: track.subjectName });

    return (
      <WeekClassCell
        crest={schools.length > 1 && school ? school : null}
        isOneClass={!hasClasses}
        isTarget={dragged !== null && takes({ from: dragged, to: shown })}
        key={toPlaceKey(shown)}
        isOneSubject={tracks.every(
          ({ classId, classSubjectId }) =>
            classId !== track.classId || classSubjectId === track.classSubjectId,
        )}
        label={hasClasses ? track.className : subjectName}
        languages={languages}
        onDrag={(isOn) => onDrag(isOn && canMove(shown) ? shown : null)}
        onDrop={() => onDrop(shown)}
        onMove={onMove && (() => onMove(shown))}
        shown={shown}
        subjectName={subjectName}
        track={track}
        when={[nameDay(shown.time.day), start && formatClockTime({ locale, time: start })]
          .filter(Boolean)
          .join(" ")}
      />
    );
  };

  return (
    <div
      className="grid gap-1.5 [--hours:2.25rem] lg:gap-2 lg:[--hours:3.25rem]"
      style={{
        gridTemplateColumns: `${hasTimes ? "var(--hours) " : ""}repeat(${days.length}, minmax(0, 1fr))`,
      }}
    >
      {hasTimes && <span />}
      {days.map((day) => (
        <h2
          className={cn(
            "flex min-w-0 flex-col items-center gap-0.5 pb-1 text-center text-xs font-medium lg:items-start lg:text-start lg:text-sm",
            !isToday(day.date) && "text-muted-foreground",
          )}
          key={day.date}
        >
          <span
            aria-current={isToday(day.date) ? "date" : undefined}
            className="flex flex-col items-center gap-0.5 lg:flex-row lg:gap-1.5"
          >
            <span className="sr-only">{nameDay(day.date)}</span>
            <span aria-hidden="true" className="first-letter:uppercase">
              {shortDay(day.date)}
            </span>
            <span
              className={cn(
                "grid size-6 place-items-center rounded-full tabular-nums",
                isToday(day.date) && "bg-success text-background forced-color-adjust-none",
              )}
            >
              {numberDay(day.date)}
            </span>
          </span>
          {listOver(day).map((name) => (
            <span
              className="text-2xs line-clamp-2 leading-3.5 font-normal wrap-anywhere lg:text-xs"
              key={name}
            >
              {name}
            </span>
          ))}
        </h2>
      ))}
      {starts.map((start) => (
        <div className="contents" key={start}>
          {hasTimes && (
            <span className="text-muted-foreground text-2xs self-center font-mono tabular-nums lg:text-xs">
              {start && formatClockTime({ locale, time: start })}
            </span>
          )}
          {days.map(({ date }) => (
            <div className="flex min-w-0 flex-col gap-1.5 lg:gap-2" key={date}>
              {classes
                .filter(({ time }) => time.day === date && (time.starts ?? "") === start)
                .map((shown) => drawCell(shown, start))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
