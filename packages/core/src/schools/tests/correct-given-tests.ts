import "server-only";
import { type Assignment, sql } from "@zoonk/db";
import { splitEvenly } from "@zoonk/utils/split-evenly";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { readBankQuestion } from "../../library/items/practice-bank";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts, listNetworkIds, listSchoolIds } from "../access/school-facts";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { correctRoundQuestions } from "../rounds/correct-round";
import { askingKindSchema } from "../work/answer-questions";
import { readAssignmentContent } from "../work/assignment-content";
import { correctQuestion } from "../work/correct-question";
import { toRightKey } from "./fix-key";
import { putKeyRight, sayKeyFixed } from "./put-key-right";
import { type Key, findKeyChange, readKey } from "./question-key";
import { isKeptByOffice, readTestRules } from "./test-rules";

const AT_ONCE = 5;
const SHOWN = ["learning", "marks", "teaching", "work"] as const;

async function correctOne({
  assignment,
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
  const { content, id: assignmentId, rules, title } = assignment;
  const kind = askingKindSchema.parse(assignment.kind);
  const { questions } = readAssignmentContent({ content, kind });
  const question = questions.find((one) => one.itemId === itemId);
  const change = question && findKeyChange(question, key);

  // A copy of a test many classes take hears of it from the office it follows.
  if (!change || (kind === "test" && isKeptByOffice({ rules: readTestRules(rules), school }))) {
    return false;
  }

  const { right } = change;

  if (kind === "test") {
    return putKeyRight({ assignment, at: now, by: "zoonk", db, now, question, right, school });
  }

  await correctQuestion({
    assignmentId,
    db,
    question: toRightKey(question, right),
    timeZone: school.timeZone,
  });

  await sayKeyFixed({ assignment, db, question, right, school, which: { title } });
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
  await correctRoundQuestions({ itemId, key, now, officeId: schoolId });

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

  const now = new Date();
  const schoolIds = [...(await listNetworkIds()), ...(await listSchoolIds())];

  for (const group of splitEvenly({ items: schoolIds, size: AT_ONCE })) {
    // oxlint-disable-next-line no-await-in-loop -- The next few start when these are done.
    await Promise.all(group.map((schoolId) => correctInSchool({ itemId, key, now, schoolId })));
  }
}
