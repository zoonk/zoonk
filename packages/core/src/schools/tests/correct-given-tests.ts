import "server-only";
import { type Assignment, eq, foundRow, sql, tables } from "@zoonk/db";
import { splitEvenly } from "@zoonk/utils/split-evenly";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { readBankQuestion } from "../../library/items/practice-bank";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts, listSchoolIds } from "../access/school-facts";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { holdClosedTest } from "../marks/settle-test";
import { oweTallies } from "../results/owe-tallies";
import { askingKindSchema } from "../work/answer-questions";
import { type GivenQuestion, readAssignmentContent } from "../work/assignment-content";
import { correctQuestion } from "../work/correct-question";
import { toJson } from "../work/to-json";
import { fixTestQuestion, sayRight, toRightKey } from "./fix-key";
import { holdTest } from "./hold-test";
import { type Key, readKey } from "./question-key";
import { type TestRules, sayWhichTest } from "./test-rules";

const AT_ONCE = 5;
const SHOWN = ["learning", "marks", "teaching", "work"] as const;

/** Where the right choice now is in the copy a school gave. Null when that copy never offered it. */
function findRight(question: GivenQuestion, key: Key): number | null {
  if (question.format === "trueFalse" && "isTrue" in key) {
    return key.isTrue ? 0 : 1;
  }

  if (question.format !== "multipleChoice" || !("text" in key)) {
    return null;
  }

  const place = question.content.options.findIndex(({ text }) => text === key.text);
  return place === -1 ? null : place;
}

/**
 * In a closed term nothing changes by itself, since nobody can be asked for a reason here. The test says what
 * we found, and its teacher sees whose mark would move. False when it already says so.
 */
async function proposeFix({
  assignmentId,
  db,
  now,
  questionId,
  right,
}: {
  assignmentId: string;
  db: SchoolsDb;
  now: Date;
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
          found: [...others, { at: now.toISOString(), questionId, right }],
        } satisfies TestRules),
      })
      .where(eq(tables.assignments.id, assignmentId))
      .returning({ id: tables.assignments.id }),
  );

  await oweTallies(db, { assignmentIds: [assignmentId] });
  return true;
}

async function correctOne({
  assignment: { classId, classSubjectId, id: assignmentId, title, ...assignment },
  db,
  itemId,
  key,
  now,
  school,
}: {
  assignment: Assignment;
  db: SchoolsDb;
  itemId: string;
  key: Key;
  now: Date;
  school: SchoolFacts;
}): Promise<boolean> {
  const kind = askingKindSchema.parse(assignment.kind);
  const { questions } = readAssignmentContent({ content: assignment.content, kind });
  const question = questions.find((one) => one.itemId === itemId);

  if (!question || question.everyoneGetsPoints) {
    return false;
  }

  const right = findRight(question, key);
  const given = readKey(question);

  if (right !== null && given && findRight(question, given) === right) {
    return false;
  }

  if (kind === "test") {
    const { isClosed } = await holdClosedTest({ assignmentId, db, now, school });

    if (isClosed) {
      return proposeFix({ assignmentId, db, now, questionId: question.id, right });
    }
  }

  const { timeZone } = school;
  const which = kind === "test" ? sayWhichTest({ ...assignment, title }) : { title };

  await (kind === "test"
    ? fixTestQuestion({
        assignmentId,
        by: "zoonk",
        db,
        now,
        questionId: question.id,
        right,
        timeZone,
      })
    : correctQuestion({ assignmentId, db, question: toRightKey(question, right), timeZone }));

  await writeSchoolHistory({
    db,
    entry: {
      action: "change",
      actor: null,
      after: { questionId: question.id, right: sayRight(question, right), ...which },
      area: "work",
      before: null,
      capability: "fixKey",
      target: {
        classId,
        classSubjectId,
        forEnrollmentIds: [],
        id: assignmentId,
        message: null,
        ownerId: null,
        personId: null,
        schoolId: school.id,
        thereIds: null,
      },
    },
  });

  return true;
}

async function correctInSchool({
  itemId,
  key,
  now,
  schoolId,
}: {
  itemId: string;
  key: Key;
  now: Date;
  schoolId: string;
}): Promise<void> {
  const asked = JSON.stringify([{ itemId }]);

  // A closed year is a record: what it says was true of that year stays.
  const rows = await workInSchool(schoolId, ({ db }) =>
    db
      .execute<{ id: string }>(sql`
        SELECT assignments.id FROM assignments
          JOIN school_classes ON school_classes.id = assignments.class_id
          JOIN school_years ON school_years.id = school_classes.year_id
        WHERE assignments.given_by_id IS NOT NULL AND assignments.kind IN ('practice', 'quickCheck', 'test')
          AND assignments.content->'questions' @> ${asked}::jsonb AND school_years.state = 'open'
        ORDER BY assignments.id`)
      .then((found) => found.rows),
  );

  // Each in its own transaction, so a school that gave it to forty classes isn't held for all of them.
  const corrected = [];

  for (const { id } of rows ?? []) {
    // oxlint-disable-next-line no-await-in-loop -- One class at a time, while the school works.
    const isCorrected = await workInSchool(schoolId, async ({ db, school }) => {
      await db.execute(sql`SELECT id FROM assignments WHERE id = ${id}::uuid FOR UPDATE`);
      const assignment = await db.query.assignments.findFirst({ where: { id } });
      return assignment ? correctOne({ assignment, db, itemId, key, now, school }) : false;
    });

    corrected.push(isCorrected);
  }

  if (corrected.some(Boolean)) {
    revalidateCacheTags(SHOWN.map((area) => getSchoolTag({ area, schoolId })));
  }
}

/**
 * The key of a question in the bank was wrong and we fixed it. Every class of an open year that was given
 * it is put right: in a test everyone gets its points, and what each student knows is worked out again. A
 * test whose term is closed waits for a person.
 * Doing it twice changes nothing more.
 */
export async function correctGivenQuestions(itemId: string): Promise<void> {
  const item = await readBankQuestion(itemId);
  const key = item && readKey(item);

  if (!key) {
    return;
  }

  const schoolIds = await listSchoolIds();

  const now = new Date();

  for (const group of splitEvenly({ items: schoolIds, size: AT_ONCE })) {
    // oxlint-disable-next-line no-await-in-loop -- The next few start when these are done.
    await Promise.all(group.map((schoolId) => correctInSchool({ itemId, key, now, schoolId })));
  }
}
