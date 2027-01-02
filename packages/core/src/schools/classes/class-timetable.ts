import { DAYS_PER_WEEK, MINUTES_PER_DAY } from "@zoonk/utils/date";
import { type z } from "zod";
import { type classMeetsSchema } from "../day/class-meets";
import { toClock, toMinutes } from "../day/clock-time";
import { type Cycle } from "../places/place-schema";
import { getUsualMinutes } from "./class-hours";
import { nameWeekday, toLetter } from "./hour-tokens";

type ClassMeets = z.output<typeof classMeetsSchema>;

export type Bell = { ends: string; starts: string };

/** One time of the week, with the subject the class has then on each day of the school's cycle. */
export type TimetableRow = Bell & { subjects: Partial<Record<number, string>> };

type TimetableSubject = { id: string; meets: ClassMeets };

/** Where a school day starts when nobody said. */
const FIRST_BELL = "07:30";
const USUAL_LESSONS = 5;

const byTime = (a: Bell, b: Bell) =>
  a.starts.localeCompare(b.starts) || a.ends.localeCompare(b.ends);

/** A class in two groups has two subjects at once, so the second gets a row of its own and none is lost. */
export function toTimetable(subjects: readonly TimetableSubject[]): TimetableRow[] {
  const rows: TimetableRow[] = [];

  for (const { id, meets } of subjects) {
    for (const { day, ends, starts } of meets) {
      const free = rows.find(
        (row) => row.starts === starts && row.ends === ends && row.subjects[day] === undefined,
      );

      if (free) {
        free.subjects[day] = id;
      } else {
        rows.push({ ends, starts, subjects: { [day]: id } });
      }
    }
  }

  return rows.toSorted(byTime);
}

/** What was just read, with what the table has in its other weeks. A line with nothing in it gives way. */
export function joinTimetables(
  rows: readonly TimetableRow[],
  read: readonly TimetableRow[],
): TimetableRow[] {
  const joined = rows
    .filter(({ subjects }) => Object.values(subjects).some(Boolean))
    .map((row) => ({ ...row, subjects: { ...row.subjects } }));

  for (const row of read) {
    const free = joined.find(
      ({ ends, starts, subjects }) =>
        starts === row.starts &&
        ends === row.ends &&
        Object.keys(row.subjects).every((day) => !subjects[Number(day)]),
    );

    if (free) {
      Object.assign(free.subjects, row.subjects);
    } else {
      joined.push(row);
    }
  }

  return joined.toSorted(byTime);
}

const inOrder = (meets: ClassMeets) => meets.toSorted((a, b) => a.day - b.day || byTime(a, b));

/** Whether two lists say the same hours, in whatever order they were kept. */
export function isSameHours(a: ClassMeets, b: ClassMeets): boolean {
  const others = inOrder(b);

  return (
    a.length === b.length &&
    inOrder(a).every(({ day, ends, starts }, index) => {
      const other = others[index];
      return other?.day === day && other.ends === ends && other.starts === starts;
    })
  );
}

/** When each subject meets, by a table of all of them. A subject that's nowhere in it meets at no time. */
export function toSubjectMeets({
  rows,
  subjectIds,
}: {
  rows: readonly TimetableRow[];
  subjectIds: readonly string[];
}): { classSubjectId: string; meets: ClassMeets }[] {
  return subjectIds.map((classSubjectId) => ({
    classSubjectId,
    meets: inOrder(
      rows.flatMap(({ ends, starts, subjects }) =>
        Object.entries(subjects)
          .filter(([, id]) => id === classSubjectId)
          .map(([day]) => ({ day: Number(day), ends, starts })),
      ),
    ),
  }));
}

/**
 * The columns of a timetable, by the day of the cycle each is: A and B, or a week's days, in the first week or
 * another. A day it has hours on is there even where the school has none.
 */
export function listTimetableDays({
  cycle,
  language,
  rows,
  week,
  weekDays,
}: {
  cycle: Cycle;
  language: string;
  rows: readonly TimetableRow[];
  /** Which week of the cycle, from 1. */
  week: number;
  /** The days of a week the school has classes on, from 1 for Monday. */
  weekDays: readonly number[];
}): { day: number; name: string }[] {
  if (cycle.by === "classDay") {
    return Array.from({ length: cycle.days }, (_, index) => ({
      day: index + 1,
      name: toLetter(index + 1),
    }));
  }

  const before = (week - 1) * DAYS_PER_WEEK;

  const used = rows
    .flatMap(({ subjects }) => Object.keys(subjects))
    .map((day) => Number(day) - before)
    .filter((day) => day > 0 && day <= DAYS_PER_WEEK && !weekDays.includes(day));

  return [...weekDays, ...new Set(used)].map((day) => ({
    day: before + day,
    name: nameWeekday({ day, language }),
  }));
}

/** The time after the last one, as long as the ones already there. */
export function getNextBell(rows: readonly Bell[]): Bell {
  const last = rows.at(-1);
  const minutes = getUsualMinutes(rows.map((row) => ({ ...row, day: 1 })));
  const starts = toMinutes(last?.ends ?? FIRST_BELL);
  const from = starts + minutes < MINUTES_PER_DAY ? starts : toMinutes(FIRST_BELL);
  return { ends: toClock(from + minutes), starts: toClock(from) };
}

/** An empty table to fill: at the bells another class has, or five lessons one after the other. */
export function makeEmptyTimetable(bells: readonly Bell[]): TimetableRow[] {
  const known = [...bells];

  while (bells.length === 0 && known.length < USUAL_LESSONS) {
    known.push(getNextBell(known));
  }

  return known.map(({ ends, starts }) => ({ ends, starts, subjects: {} }));
}
