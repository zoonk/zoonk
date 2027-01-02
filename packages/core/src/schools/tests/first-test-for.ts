import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { asc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, notLeftOn } from "../access/school-day";
import { WORK_STATE_FIELDS, findWorkState } from "../work/given-rows";
import { toJson } from "../work/to-json";
import { holdTest, toDraftContent } from "./hold-test";
import { testTitleSchema } from "./test-change";
import { type TestRules, readTestRules, sayWhichTest } from "./test-rules";

/** What a class's first test in each subject is to somebody who joined after it. */
export type FirstTest = {
  /** The one the whole class took. */
  classTestId: string;
  classSubjectId: string;
  /** Theirs: the class's own when they answered it, or one made for them alone. */
  own: { assignmentId: string; isDone: boolean } | null;
};

/** Each subject's first test, the latest one given to the whole class, in the order the class took them. */
export async function listFirstTests({
  classId,
  db,
  enrollmentId,
  now,
}: {
  classId: string;
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
}): Promise<FirstTest[]> {
  const rows = await db.query.assignments.findMany({
    columns: { content: false },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { classId, kind: "test" },
    with: { works: { ...WORK_STATE_FIELDS, where: { enrollmentId } } },
  });

  const tests = rows.filter(({ rules }) => readTestRules(rules).isFirst);

  const ofClass = new Map(
    tests
      .filter((test) => test.givenById !== null && test.enrollmentIds.length === 0)
      .map((test) => [test.classSubjectId, test]),
  );

  return [...ofClass].map(([classSubjectId, classTest]) => {
    const alone = tests.findLast(
      (test) => test.classSubjectId === classSubjectId && test.enrollmentIds.includes(enrollmentId),
    );

    const own = alone ?? (classTest.works.length > 0 ? classTest : null);
    const state = own && findWorkState({ asked: own, now, tries: own.works });

    return {
      classSubjectId,
      classTestId: classTest.id,
      own: own && { assignmentId: own.id, isDone: state === "done" || state === "toCheck" },
    };
  });
}

/**
 * The class's first test for one student who joined after it, as a draft: the same questions, on paper or a
 * screen as their teacher likes. Asked for twice, it's the same one.
 */
export const draftFirstTest = defineSchoolChange({
  area: "work",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    enrollmentId: uuidSchema(),
    title: testTitleSchema,
  }),
  name: "draftFirstTest",
  needsLessons: true,
  output: z.object({ assignmentId: uuidSchema() }),
  run: async ({ db, now, school, target }, { classSubjectId, enrollmentId, title }) => {
    const classId = target.classId ?? "";

    const student = await db.query.enrollments.findFirst({
      columns: { id: true },
      where: {
        ...notLeftOn(getSchoolDay({ now, timeZone: school.timeZone })),
        classId,
        id: enrollmentId,
      },
    });

    if (!student) {
      return refuse("notInClass");
    }

    const find = async () => {
      const tests = await listFirstTests({ classId, db, enrollmentId, now });
      return tests.find((test) => test.classSubjectId === classSubjectId) ?? refuse("notThere");
    };

    // Held first, so a second tap finds what the first one made.
    const { classTestId } = await find();
    const { content, row, rules } = await holdTest(db, classTestId);
    const { own } = await find();

    if (own) {
      return { after: sayWhichTest(row), before: null, output: { assignmentId: own.assignmentId } };
    }

    // One whose key was wrong is asked again with the right one, or not at all when nobody has it.
    const questions = content.questions
      .filter(({ hasNoKey }) => !hasNoKey)
      .map(({ everyoneGetsPoints: _given, ...question }) => question);

    const id = randomUUIDv7();
    const { levels, way } = rules;

    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toDraftContent(questions),
        enrollmentIds: [enrollmentId],
        id,
        kind: "test",
        rules: toJson({
          isFirst: true,
          levels,
          versions: 1,
          way: way === "cards" ? "paper" : way,
        } satisfies Partial<TestRules>),
        title,
      });

    return { after: { enrollmentId }, before: null, output: { assignmentId: id } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
