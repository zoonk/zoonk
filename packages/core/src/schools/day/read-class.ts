import "server-only";
import { foundRow } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type CalendarDay, buildCalendar } from "../places/calendar";
import { type YearRules, yearRulesSchema } from "../places/year-schema";

/** A class of one grade or several follows the first one's calendar and way of taking attendance. */
export function getMainGrade({ gradeKeys }: { gradeKeys: readonly string[] }): string {
  return gradeKeys[0] ?? "";
}

/** One calendar for each year and grade, however many classes ask. */
export function makeCalendars(): (input: {
  grade: string;
  rules: YearRules;
  yearId: string;
}) => CalendarDay[] {
  const made = new Map<string, CalendarDay[]>();

  return ({ grade, rules, yearId }) => {
    const key = `${yearId}:${grade}`;
    const calendar = made.get(key) ?? buildCalendar({ grade, rules });
    made.set(key, calendar);
    return calendar;
  };
}

/** A class with its subjects, its year and the rules of that year. */
export async function readClassInYear({ classId, db }: { classId: string; db: SchoolsDb }) {
  const row = foundRow(
    await db.query.schoolClasses.findFirst({
      where: { id: classId },
      with: { subjects: { orderBy: { id: "asc" } }, year: true },
    }),
  );

  return { ...row, rules: yearRulesSchema.parse(row.year.rules) };
}

/** A class with its year's own rules, for what happens on one of its days. */
export async function readClassDays({ classId, db }: { classId: string; db: SchoolsDb }) {
  const { rules, ...row } = await readClassInYear({ classId, db });
  const grade = getMainGrade(row);

  return {
    calendar: buildCalendar({ grade, rules }),
    grade,
    isOpen: row.year.state !== "closed",
    name: row.name,
    rules,
    subjects: row.subjects,
  };
}

export type ClassDays = Awaited<ReturnType<typeof readClassDays>>;
