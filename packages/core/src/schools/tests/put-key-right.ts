import "server-only";
import { type Assignment, eq, foundRow, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { toClassTarget } from "../access/targets";
import { writeSchoolHistory } from "../history/write-history";
import { holdClosedTest } from "../marks/settle-test";
import { oweTallies } from "../results/owe-tallies";
import { type GivenQuestion } from "../work/assignment-content";
import { toJson } from "../work/to-json";
import { fixTestQuestion, sayRight } from "./fix-key";
import { holdTest } from "./hold-test";
import { type TestRules, sayWhichTest } from "./test-rules";

/**
 * In a closed term nothing changes by itself, since nobody can be asked for a reason here. The test says what
 * we found, and its teacher sees whose mark would move. False when it already says so.
 */
async function proposeFix({
  assignmentId,
  at,
  db,
  questionId,
  right,
}: {
  assignmentId: string;
  /** When it was found. */
  at: Date;
  db: SchoolsDb;
  questionId: string;
  right: number | null;
}): Promise<boolean> {
  const { rules } = await holdTest(db, assignmentId);

  if (rules.found.some((one) => one.questionId === questionId && one.right === right)) {
    return false;
  }

  const others = rules.found.filter((one) => one.questionId !== questionId);

  foundRow(
    await db
      .update(tables.assignments)
      .set({
        rules: toJson({
          ...rules,
          found: [...others, { at: at.toISOString(), questionId, right }],
        } satisfies TestRules),
      })
      .where(eq(tables.assignments.id, assignmentId))
      .returning({ id: tables.assignments.id }),
  );

  await oweTallies(db, { assignmentIds: [assignmentId] });
  return true;
}

/** The key of a question was put right with nobody at this school pressing anything, as the history says it. */
export async function sayKeyFixed({
  assignment: { classId, classSubjectId, id },
  db,
  question,
  right,
  school,
  which,
}: {
  assignment: Pick<Assignment, "classId" | "classSubjectId" | "id">;
  db: SchoolsDb;
  question: GivenQuestion;
  right: number | null;
  school: SchoolFacts;
  which: ReturnType<typeof sayWhichTest>;
}): Promise<void> {
  await writeSchoolHistory({
    db,
    entry: {
      action: "change",
      actor: null,
      after: { questionId: question.id, right: sayRight(question, right), ...which },
      area: "work",
      before: null,
      capability: "fixKey",
      target: { ...toClassTarget({ classId, schoolId: school.id }), classSubjectId, id },
    },
  });
}

/**
 * A key somebody outside this school found wrong, in one given test: everyone gets the points, and in a closed term
 * it's only said, for a person to decide. False when the test already says so.
 */
export async function putKeyRight({
  assignment,
  at,
  by,
  db,
  now,
  question,
  right,
  school,
}: {
  assignment: Assignment;
  at: Date;
  by: "office" | "zoonk";
  db: SchoolsDb;
  now: Date;
  question: GivenQuestion;
  right: number | null;
  school: SchoolFacts;
}): Promise<boolean> {
  const { id: assignmentId } = assignment;
  const { isClosed } = await holdClosedTest({ assignmentId, db, now, school });

  if (isClosed) {
    return proposeFix({ assignmentId, at, db, questionId: question.id, right });
  }

  const { timeZone } = school;
  await fixTestQuestion({ assignmentId, at, by, db, questionId: question.id, right, timeZone });
  await sayKeyFixed({ assignment, db, question, right, school, which: sayWhichTest(assignment) });
  return true;
}
