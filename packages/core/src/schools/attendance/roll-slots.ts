import { listMeetings } from "../day/class-meets";
import { toClock, toMinutes } from "../day/clock-time";
import { type ClassDays } from "../day/read-class";
import { hasClasses } from "../places/cycle";
import { ruleFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";

export type RollSlot = {
  classSubjectId: string | null;
  slot: number;
  /** When its lesson starts, by the school's clock. */
  starts: string | null;
  subjectKey: string | null;
};

/** How often a grade takes attendance. */
export function getTaken({
  grade,
  rules,
}: {
  grade: string;
  rules: Pick<YearRules, "attendance" | "stages">;
}) {
  return (
    ruleFor({ grade, rules: rules.attendance.taken, stages: rules.stages }) ?? {
      every: "day" as const,
      sessionsADay: 1,
    }
  );
}

/** No school has a session or a lesson without a time past this number, and no lesson starts before it. */
const FIRST_LESSON_MINUTE = 60;

/** The clock time of a lesson's slot. Null for a day's or a session's, which are only counted. */
export function getLessonTime(slot: number): string | null {
  return slot < FIRST_LESSON_MINUTE ? null : toClock(slot);
}

/** Each time a class takes attendance on a day, in order. Empty on a day without classes. */
export function listRollSlots({
  calendar,
  date,
  grade,
  rules,
  subjects,
}: Pick<ClassDays, "calendar" | "grade" | "rules"> & {
  date: string;
  subjects: readonly Pick<ClassDays["subjects"][number], "id" | "meets" | "subjectKey">[];
}): RollSlot[] {
  if (!calendar.some((day) => day.date === date && hasClasses(day))) {
    return [];
  }

  const { every, sessionsADay } = getTaken({ grade, rules });

  if (every !== "lesson") {
    return Array.from({ length: every === "day" ? 1 : sessionsADay }, (_, index) => ({
      classSubjectId: null,
      slot: index + 1,
      starts: null,
      subjectKey: null,
    }));
  }

  return subjects
    .flatMap(({ id, meets, subjectKey }, index) =>
      listMeetings({ calendar, date, meets, rules }).map(({ starts }) => ({
        classSubjectId: id,
        // A lesson nobody gave a time takes its subject's place, before any real minute of a school day.
        slot: starts === null ? index + 1 : toMinutes(starts),
        starts,
        subjectKey,
      })),
    )
    .toSorted((a, b) => a.slot - b.slot);
}
