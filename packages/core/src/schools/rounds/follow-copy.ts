import "server-only";
import { type Assignment, type TestRound, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { holdTest, toDraftContent } from "../tests/hold-test";
import { putKeyRight } from "../tests/put-key-right";
import { toClosing } from "../tests/test-days";
import { type TestRules, readTestRules } from "../tests/test-rules";
import { toJson } from "../work/to-json";
import { type RoundPlace } from "./list-places";
import { type ReadRoundTest, isUnread } from "./round-rules";

/** What an office gives, as its own records say it. */
export type GivenRound = { round: TestRound; tests: ReadRoundTest[] };
export type RoundWindow = NonNullable<TestRules["window"]>;

/** What a class's copy says of the round, for a teacher who has yet to give it or one who did. */
function toRules({
  payload: { round },
  rules,
  test,
  window,
}: {
  payload: GivenRound;
  rules: TestRules;
  test: ReadRoundTest;
  window: RoundWindow;
}): TestRules {
  return {
    ...rules,
    minutes: test.rules.minutes,
    round: {
      ownerId: round.schoolId,
      roundId: round.id,
      saysWrong: (rules.round?.saysWrong ?? []).filter(
        (said) =>
          isUnread(said, test.rules.kept) &&
          !test.rules.fixed.some(({ questionId }) => questionId === said.questionId),
      ),
    },
    window,
  };
}

async function saveCopy(
  db: SchoolsDb,
  {
    id,
    ...changed
  }: Partial<Omit<Assignment, "content" | "rules">> & {
    content?: ReturnType<typeof toDraftContent>;
    id: string;
    rules: ReturnType<typeof toJson>;
  },
): Promise<void> {
  foundRow(
    await db
      .update(tables.assignments)
      .set(changed)
      .where(eq(tables.assignments.id, id))
      .returning({ id: tables.assignments.id }),
  );
}

/** Which keys the office put right, before anyone in this class had answered. */
function toFixed({ rules: { fixed } }: ReadRoundTest): TestRules["fixed"] {
  return fixed.map(({ at, by, questionId }) => ({ at, by, questionId }));
}

/** What a teacher hasn't given yet is the office's still, so all of it is written again. */
function refreshCopy(
  db: SchoolsDb,
  {
    copy,
    payload,
    test,
    window,
  }: {
    copy: { id: string; rules: TestRules };
    payload: GivenRound;
    test: ReadRoundTest;
    window: RoundWindow;
  },
): Promise<void> {
  return saveCopy(db, {
    content: toDraftContent(test.questions),
    dueAt: null,
    givenById: null,
    id: copy.id,
    opensAt: null,
    roundRevision: payload.round.revision,
    rules: toJson({
      ...toRules({ payload, rules: copy.rules, test, window }),
      fixed: toFixed(test),
      isOverDays: false,
      sheets: [],
    } satisfies TestRules),
    title: payload.round.title,
  });
}

/**
 * A copy its class already has: its keys and its window follow, and nothing else ever does. One whose day the
 * office moved out of the window, and nobody sat, goes back to its teacher for another.
 */
async function followGiven(
  db: SchoolsDb,
  {
    now,
    payload,
    row,
    school,
    test,
    window,
  }: {
    now: Date;
    payload: GivenRound;
    row: Assignment;
    school: SchoolFacts;
    test: ReadRoundTest;
    window: RoundWindow;
  },
): Promise<void> {
  const { id } = row;
  const rules = readTestRules(row.rules);
  const endsAt = toClosing({ day: window.lastDay, ends: null, timeZone: school.timeZone });
  const isStranded = row.opensAt !== null && row.opensAt > endsAt;

  if (isStranded && (await db.$count(tables.works, eq(tables.works.assignmentId, id))) === 0) {
    await refreshCopy(db, { copy: { id, rules }, payload, test, window });
    return;
  }

  const saidAt = new Map(
    [...rules.fixed, ...rules.found].map(({ at, questionId }) => [questionId, at]),
  );

  for (const { at, by, questionId, right } of test.rules.fixed) {
    const question = test.questions.find((one) => one.id === questionId);

    if (question && saidAt.get(questionId) !== at) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await putKeyRight({
        assignment: row,
        at: new Date(at),
        by,
        db,
        now,
        question,
        right,
        school,
      });
    }
  }

  // Whoever is in the middle of it stops with everyone.
  await db.execute(sql`
    UPDATE works SET ends_at = ${endsAt}::timestamp
    WHERE assignment_id = ${id}::uuid AND state = 'started' AND ends_at > ${endsAt}::timestamp`);

  const { rules: corrected } = await holdTest(db, id);

  await saveCopy(db, {
    dueAt: row.dueAt && row.dueAt > endsAt ? endsAt : row.dueAt,
    id,
    roundRevision: payload.round.revision,
    rules: toJson(toRules({ payload, rules: corrected, test, window })),
  });
}

/** One class's copy, held so its teacher gives it before or after this and never in the middle. */
export async function followCopy(
  db: SchoolsDb,
  {
    copyId,
    tests,
    ...given
  }: {
    copyId: string;
    now: Date;
    payload: GivenRound;
    school: SchoolFacts;
    tests: ReadonlyMap<string, ReadRoundTest>;
    window: RoundWindow;
  },
): Promise<boolean> {
  await db.execute(sql`SELECT id FROM assignments WHERE id = ${copyId}::uuid FOR UPDATE`);
  const row = await db.query.assignments.findFirst({ where: { id: copyId } });
  const test = row && tests.get(row.roundTestId ?? "");

  // Another run knew more than this one.
  if (!row || !test || (row.roundRevision ?? 0) >= given.payload.round.revision) {
    return false;
  }

  await (row.givenById
    ? followGiven(db, { ...given, row, test })
    : refreshCopy(db, { ...given, copy: { id: row.id, rules: readTestRules(row.rules) }, test }));

  return true;
}

/** Copies nobody was given leave with what they were a copy of, and one a class has is its teacher's own from then on. */
export async function letGo(
  db: SchoolsDb,
  copies: readonly Pick<Assignment, "givenById" | "id">[],
) {
  const ids = (isGiven: boolean) => ({
    in: copies.filter(({ givenById }) => (givenById !== null) === isGiven).map(({ id }) => id),
  });

  await db
    .delete(tables.assignments)
    .where(matching.assignments({ givenById: { isNull: true }, id: ids(false) }));

  await db
    .update(tables.assignments)
    .set({
      roundRevision: null,
      roundTestId: null,
      rules: sql`${tables.assignments.rules} - 'round' - 'window'`,
    })
    .where(matching.assignments({ id: ids(true) }));
}

/** A copy for each class that has none yet, its teacher's to give. How many are new. */
export async function addCopies(
  db: SchoolsDb,
  {
    payload,
    places,
    window,
  }: { payload: GivenRound; places: readonly RoundPlace[]; window: RoundWindow },
): Promise<number> {
  if (places.length === 0) {
    return 0;
  }

  const added = await db
    .insert(tables.assignments)
    .values(
      places.map(({ classId, classSubjectId, test }) => ({
        classId,
        classSubjectId,
        content: toDraftContent(test.questions),
        gradeKey: test.gradeKey,
        kind: "test" as const,
        roundRevision: payload.round.revision,
        roundTestId: test.id,
        rules: toJson({
          ...toRules({ payload, rules: readTestRules({}), test, window }),
          fixed: toFixed(test),
        } satisfies TestRules),
        title: payload.round.title,
      })),
    )
    .onConflictDoNothing()
    .returning({ id: tables.assignments.id });

  return added.length;
}
