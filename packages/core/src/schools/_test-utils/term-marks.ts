import { randomUUID } from "node:crypto";
import { tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { vi } from "vitest";
import { changeSchool } from "../access/run-school-capability";
import { closeTerm } from "../marks/close-term";
import { type YearRules } from "../places/year-schema";
import { type SeededName } from "../seed/seeded-ids";
import { readYear } from "../years/saved-year";
import { type makeOneSchool } from "./one-school";

export type OneSchool = Awaited<ReturnType<typeof makeOneSchool>>;

export type ColumnToWrite = {
  className: string;
  isRecovery?: boolean;
  marks: readonly (readonly [SeededName, number | string])[];
  subject: string;
  termKey: string;
  title?: string;
  weight?: number;
};

/** Columns a teacher made on their term's first day, with what each student got in them. */
export async function writeColumns(
  school: OneSchool,
  columns: readonly ColumnToWrite[],
): Promise<string[]> {
  const made = columns.map((column) => ({ ...column, id: randomUUID() }));

  await school.within(async (db) => {
    const { rules } = await readYear(db, school.yearId);
    const startOf = new Map(rules.terms.map(({ key, starts }) => [key, starts]));

    if (made.length > 0) {
      await db
        .insert(tables.markColumns)
        .values(
          made.map(
            ({ className, id, isRecovery, subject, termKey, title = "Test", weight = 1 }) => ({
              classId: school.classId(className),
              classSubjectId: school.subjectId(className, subject),
              createdAt: new Date(`${startOf.get(termKey)}T18:00:00Z`),
              id,
              isRecovery,
              key: id,
              termKey,
              title,
              weight,
            }),
          ),
        );
    }

    const marks = made.flatMap((column) =>
      column.marks.map(([student, mark]) => ({
        ...(typeof mark === "number"
          ? { level: null, number: mark }
          : { level: mark, number: null }),
        classId: school.classId(column.className),
        columnId: column.id,
        enrollmentId: school.enrollmentId(student),
      })),
    );

    if (marks.length > 0) {
      await db.insert(tables.marks).values(marks);
    }
  });

  return made.map(({ id }) => id);
}

/** Moves a frozen clock to the last day of the school's year, and says the year's rules. */
export async function goToYearEnd(school: OneSchool): Promise<YearRules> {
  const { rules } = await school.within((db) => readYear(db, school.yearId));
  vi.setSystemTime(new Date(`${rules.ends}T12:00:00Z`));
  return rules;
}

/** Days when attendance was taken by the class, and how many of them each named student missed. */
export async function writeDays({
  className,
  days,
  missed,
  rules,
  school,
  students,
}: {
  className: string;
  days: number;
  missed: readonly (readonly [SeededName, number])[];
  rules: YearRules;
  school: OneSchool;
  students: readonly SeededName[];
}): Promise<void> {
  const classId = school.classId(className);
  const first = Date.parse(`${rules.terms.at(-1)?.starts}T00:00:00Z`);
  const toDay = (index: number) => new Date(first + index * MS_PER_DAY);
  const code = rules.attendance.codes.find(({ meaning }) => meaning === "unexcused")?.key ?? "";

  const rolls = Array.from({ length: days }, (_, index) => ({
    classId,
    day: toDay(index),
    expected: students.map((student) => school.enrollmentId(student)),
    id: randomUUID(),
    takenAt: toDay(index),
  }));

  await school.within(async (db) => {
    if (rolls.length > 0) {
      await db.insert(tables.attendanceRolls).values(rolls);
    }

    const marks = missed.flatMap(([student, count]) =>
      rolls
        .slice(0, count)
        .map((roll) => ({
          classId,
          code,
          enrollmentId: school.enrollmentId(student),
          meaning: "unexcused" as const,
          rollId: roll.id,
        })),
    );

    if (marks.length > 0) {
      await db.insert(tables.attendanceMarks).values(marks);
    }
  });
}

export async function closeTerms({
  className,
  school,
  subject,
  termKeys,
}: {
  className: string;
  school: OneSchool;
  subject: string;
  termKeys: readonly string[];
}): Promise<void> {
  const classSubjectId = school.subjectId(className, subject);

  for (const termKey of termKeys) {
    // oxlint-disable-next-line no-await-in-loop -- Each is held until the one before is saved.
    const answer = await changeSchool(closeTerm, { classSubjectId, termKey });

    if (answer.status !== "ready") {
      throw new Error(`Term ${termKey} of ${subject} didn't close: ${JSON.stringify(answer)}`);
    }
  }
}

/** What each of these students got in a term of math, with no marks behind it. Open when nobody closed it. */
export function writeResults(
  school: OneSchool,
  {
    className,
    closedAt,
    students,
    termKey,
    value,
  }: {
    className: string;
    closedAt: Date | null;
    students: readonly SeededName[];
    termKey: string;
    value: number;
  },
) {
  return school.within((db) =>
    db
      .insert(tables.termResults)
      .values(
        students.map((name) => ({
          calculated: { gradeKey: className.slice(0, 1), parts: [], value },
          classId: school.classId(className),
          classSubjectId: school.subjectId(className, "math"),
          closedAt,
          enrollmentId: school.enrollmentId(name),
          present: [],
          termKey,
        })),
      ),
  );
}
