import "server-only";
import { tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { workInSchool } from "../access/work-in-school";
import { toHomeworkKey } from "../marks/mark-columns";
import { findCurrentTerm } from "../marks/term-days";
import { FIRST_VERSION } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { readYear } from "../years/saved-year";
import { answerPractice } from "./seed-class-work";
import {
  type SeededName,
  seededClassId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const DAYS_AGO = 6;

/** A test the whole class took last week with its results out, and the columns of marks that fill themselves. */
export async function seedClassTest({
  className,
  itemIds,
  school: { classes, key },
  teacher,
}: {
  className: string;
  itemIds: readonly string[];
  school: SeededSchool;
  teacher: SeededName;
}): Promise<void> {
  const copied = await copyBankQuestions(itemIds);
  const questions = copied.map(({ question }) => question);
  const assignmentId = seededId(key, "assignment", className, "test");
  const classId = seededClassId(key, className);
  const classSubjectId = seededSubjectId(key, { name: className, subject: "math" });
  const teacherId = seededPersonId(key, teacher);
  const students = classes.find(({ name }) => name === className)?.students ?? [];
  const takenAt = new Date(Date.now() - DAYS_AGO * MS_PER_DAY);

  await workInSchool(seededId(key, "school"), async ({ db, school }) => {
    const { rules } = await readYear(db, seededId(key, "year"));
    const term = findCurrentTerm({ terms: rules.terms, today: toIsoDay(takenAt) });

    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toJson({
          questions,
          versions: {
            [FIRST_VERSION]: makeVersion({ assignmentId, letter: FIRST_VERSION, questions }),
          },
        }),
        createdAt: takenAt,
        dueAt: takenAt,
        givenById: teacherId,
        id: assignmentId,
        kind: "test",
        resultsAt: new Date(takenAt.getTime() + MS_PER_DAY),
        title: "Ratios test",
      })
      .onConflictDoNothing();

    await answerPractice({
      assignmentId,
      classId,
      db,
      key,
      students,
      teacherId,
      timeZone: school.timeZone,
    });

    const inTerm = { classId, classSubjectId, termKey: term?.key ?? "" };

    await db
      .insert(tables.markColumns)
      .values([
        {
          ...inTerm,
          createdAt: new Date(`${term?.starts}T19:00:00Z`),
          id: seededId(key, "column", className, "homework"),
          key: toHomeworkKey(inTerm.termKey),
          title: "Homework",
        },
        {
          ...inTerm,
          assignmentId,
          createdAt: takenAt,
          id: seededId(key, "column", className, "test"),
          key: assignmentId,
          title: "Ratios test",
          weight: 2,
        },
      ])
      .onConflictDoNothing();
  });
}
