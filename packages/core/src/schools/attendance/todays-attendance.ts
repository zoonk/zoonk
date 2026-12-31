import "server-only";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type ClassDays, getMainGrade } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { buildCalendar } from "../places/calendar";
import { type YearRules } from "../places/year-schema";
import { listRollSlots } from "./roll-slots";
import { getRollStart } from "./roll-start";

const cameSchema = z.object({ here: z.int(), of: z.int() });

export const todaysAttendanceSchema = z.object({
  day: z.iso.date(),
  slot: z.int(),
  /** Null until someone says "Done". */
  taken: cameSchema.nullable(),
});

const PRESENT = new Set(["late", "present"]);

/** What was taken of a class today, by the school's clock. */
export function readTodaysRolls({
  classId,
  db,
  now,
  timeZone,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  timeZone: string;
}) {
  return db.query.attendanceRolls.findMany({
    columns: { expected: true, slot: true },
    where: { classId, day: { eq: parseIsoDay(toIsoDay(getSchoolDay({ now, timeZone }))) } },
    with: { marks: { columns: { meaning: true } } },
  });
}

/** The time of today that's on or was last, or the first one while the day hasn't begun. */
export function findTodaysAttendance({
  gradeKeys,
  isTheirs,
  now,
  rolls,
  rules,
  subjects,
  timeZone,
}: {
  gradeKeys: readonly string[];
  /** Whether a subject's attendance is this person's to read, where each lesson takes its own. */
  isTheirs: (classSubjectId: string) => boolean;
  now: Date;
  rolls: Awaited<ReturnType<typeof readTodaysRolls>>;
  rules: YearRules;
  subjects: readonly Pick<ClassDays["subjects"][number], "id" | "meets" | "subjectKey">[];
  timeZone: string;
}): z.output<typeof todaysAttendanceSchema> | null {
  const day = toIsoDay(getSchoolDay({ now, timeZone }));
  const grade = getMainGrade({ gradeKeys });
  const calendar = buildCalendar({ grade, rules });

  const slots = listRollSlots({ calendar, date: day, grade, rules, subjects }).filter(
    ({ classSubjectId }) => classSubjectId === null || isTheirs(classSubjectId),
  );

  const slot =
    slots.findLast(
      (one) =>
        toInstant({
          day,
          time: getRollStart({ calendar, day, rules, slot: one, subjects }),
          timeZone,
        }) <= now,
    ) ?? slots[0];

  if (!slot) {
    return null;
  }

  const roll = rolls.find((one) => one.slot === slot.slot);
  const away = roll?.marks.filter(({ meaning }) => !PRESENT.has(meaning)).length ?? 0;

  return {
    day,
    slot: slot.slot,
    taken: roll ? { here: roll.expected.length - away, of: roll.expected.length } : null,
  };
}
