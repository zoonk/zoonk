import { randomUUID } from "node:crypto";
import { MS_PER_DAY } from "@zoonk/utils/date";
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

    await db.markColumn.createMany({
      data: made.map(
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
    });

    await db.mark.createMany({
      data: made.flatMap(({ className, id, marks }) =>
        marks.map(([student, mark]) => ({
          ...(typeof mark === "number"
            ? { level: null, number: mark }
            : { level: mark, number: null }),
          classId: school.classId(className),
          columnId: id,
          enrollmentId: school.enrollmentId(student),
        })),
      ),
    });
  });

  return made.map(({ id }) => id);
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
    await db.attendanceRoll.createMany({ data: rolls });

    await db.attendanceMark.createMany({
      data: missed.flatMap(([student, count]) =>
        rolls
          .slice(0, count)
          .map((roll) => ({
            classId,
            code,
            enrollmentId: school.enrollmentId(student),
            meaning: "unexcused" as const,
            rollId: roll.id,
          })),
      ),
    });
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
