import "server-only";
import {
  type Assignment,
  type TestRound,
  db as anyone,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts, readSchoolFacts } from "../access/school-facts";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  hasDueSchoolWork,
  hurrySchoolWorks,
  takeDueSchoolWork,
} from "../due/school-due";
import { holdTest, toDraftContent } from "../tests/hold-test";
import { isWindowOver } from "../tests/may-read-results";
import { putKeyRight } from "../tests/put-key-right";
import { toClosing } from "../tests/test-days";
import { type TestRules, readTestRules } from "../tests/test-rules";
import { toJson } from "../work/to-json";
import { readRoundTests } from "./hold-round";
import { type ReadRoundTest } from "./round-rules";

const KIND = "followRound";
const SHOWN = ["learning", "marks", "teaching", "work"] as const;

type Payload = { round: TestRound; tests: ReadRoundTest[] };
type Followed = Pick<TakenWork, "rowId" | "schoolId">;
type Window = NonNullable<TestRules["window"]>;

/** What an office gives now, as its own records say it. Null once it's gone. */
function readPayload(officeId: string, roundId: string): Promise<Payload | null> {
  return workInSchool(officeId, async ({ db }) => {
    const round = await db.query.testRounds.findFirst({ where: { id: roundId } });
    return round ? { round, tests: await readRoundTests(db, roundId) } : null;
  });
}

/** Its first and last day. Null for one that isn't given. */
function toWindow(round: TestRound | undefined): Window | null {
  return round?.givenAt && round.firstDay && round.lastDay
    ? { firstDay: toIsoDay(round.firstDay), lastDay: toIsoDay(round.lastDay) }
    : null;
}

/**
 * The job itself, held from its first moment. A class or a round that changes meanwhile waits here, and owes it
 * again after: what this run couldn't have seen is never lost.
 */
async function holdJob(db: SchoolsDb, roundId: string): Promise<void> {
  await db.execute(sql`
    SELECT id FROM school_dues WHERE kind = ${KIND} AND row_id = ${roundId}::uuid FOR UPDATE`);
}

/** Looked at again each day while a class or a school may still come, and over after the last one. */
async function endJob(
  db: SchoolsDb,
  { isOn, now, roundId }: { isOn: boolean; now: Date; roundId: string },
): Promise<void> {
  const work = { kind: KIND, rowId: roundId } as const;

  await (isOn
    ? delaySchoolWork(db, { ...work, dueAt: new Date(now.getTime() + MS_PER_DAY) })
    : finishSchoolWork(db, work));
}

/** A town's own part: handing the job on to each of its schools, which it never writes in itself. */
async function handOn({ now, rowId, school }: Followed & { now: Date; school: SchoolFacts }) {
  const before = await readPayload(school.id, rowId);

  const inside = await anyone.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { parentId: school.id },
  });

  for (const { id } of inside) {
    // oxlint-disable-next-line no-await-in-loop -- Each school's rows open in a transaction of their own.
    await workInSchool(id, ({ db }) =>
      hurrySchoolWorks(db, { dueAt: now, kind: KIND, rowIds: [rowId] }),
    );
  }

  await workInSchool(school.id, async ({ db }) => {
    await holdJob(db, rowId);
    const round = await db.query.testRounds.findFirst({ where: { id: rowId } });

    // It moved on while the schools were told, so they're told again.
    if (round?.revision !== before?.round.revision) {
      await delaySchoolWork(db, { dueAt: now, kind: KIND, rowId });
      return;
    }

    const window = toWindow(round);
    const isOn = window !== null && !isWindowOver({ ...window, now, timeZone: school.timeZone });
    await endJob(db, { isOn, now, roundId: rowId });
  });
}

/** Every class that has a grade of it in its subject, in a year that's open on one of its days. */
async function listPlaces(
  db: SchoolsDb,
  { round: { firstDay, lastDay }, tests }: Payload,
): Promise<{ classId: string; classSubjectId: string; test: ReadRoundTest }[]> {
  if (!firstDay || !lastDay) {
    return [];
  }

  const subjects = await db.query.classSubjects.findMany({
    orderBy: { id: "asc" },
    where: {
      schoolClass: {
        year: { endsOn: { gte: firstDay }, startsOn: { lte: lastDay }, state: "open" },
      },
      subjectKey: { in: tests.map(({ subjectKey }) => subjectKey) },
    },
    with: { schoolClass: { columns: { gradeKeys: true } } },
  });

  return subjects.flatMap(({ classId, id, schoolClass, subjectKey }) =>
    tests
      .filter(
        (test) => test.subjectKey === subjectKey && schoolClass.gradeKeys.includes(test.gradeKey),
      )
      .map((test) => ({ classId, classSubjectId: id, test })),
  );
}

/** What a class's copy says of the round, for a teacher who has yet to give it or one who did. */
function toRules({
  payload: { round },
  rules,
  test,
  window,
}: {
  payload: Payload;
  rules: TestRules;
  test: ReadRoundTest;
  window: Window;
}): TestRules {
  return {
    ...rules,
    minutes: test.rules.minutes,
    round: {
      ownerId: round.schoolId,
      roundId: round.id,
      saysWrong: (rules.round?.saysWrong ?? []).filter(
        ({ questionId }) => !test.rules.fixed.some((one) => one.questionId === questionId),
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
    payload: Payload;
    test: ReadRoundTest;
    window: Window;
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
      fixed: test.rules.fixed.map(({ at, by, questionId }) => ({ at, by, questionId })),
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
    payload: Payload;
    row: Assignment;
    school: SchoolFacts;
    test: ReadRoundTest;
    window: Window;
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

  const { rules: corrected } = await holdTest(db, id);

  await saveCopy(db, {
    dueAt: row.dueAt && row.dueAt > endsAt ? endsAt : row.dueAt,
    id,
    roundRevision: payload.round.revision,
    rules: toJson(toRules({ payload, rules: corrected, test, window })),
  });
}

/** One class's copy, held so its teacher gives it before or after this and never in the middle. */
async function followCopy(
  db: SchoolsDb,
  {
    copyId,
    tests,
    ...given
  }: {
    copyId: string;
    now: Date;
    payload: Payload;
    school: SchoolFacts;
    tests: ReadonlyMap<string, ReadRoundTest>;
    window: Window;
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
async function letGo(db: SchoolsDb, copies: readonly Pick<Assignment, "givenById" | "id">[]) {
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

/** Whose round it is, for this school now: its own, or the town's it's in at this very moment. */
async function findOffice(school: SchoolFacts, roundId: string): Promise<Payload | null> {
  const own = await readPayload(school.id, roundId);
  return own ?? (school.parentId ? readPayload(school.parentId, roundId) : null);
}

function isForSchool({ round: { forSchoolIds, givenAt } }: Payload, schoolId: string): boolean {
  return givenAt !== null && (forSchoolIds.length === 0 || forSchoolIds.includes(schoolId));
}

/** Everything one school owes a round, in one transaction. True when a page of its people changed. */
async function matchCopies(
  db: SchoolsDb,
  {
    now,
    payload,
    roundId,
    school,
  }: { now: Date; payload: Payload | null; roundId: string; school: SchoolFacts },
): Promise<boolean> {
  await holdJob(db, roundId);

  // Held as it is now: a school that left its town meanwhile gets nothing more from it.
  const [held] = (
    await db.execute<{ parentId: string | null }>(sql`
    SELECT parent_id AS "parentId" FROM schools WHERE id = ${school.id}::uuid FOR SHARE`)
  ).rows;

  const officeIds = [school.id, held?.parentId ?? null];

  const all = await db.query.assignments.findMany({
    columns: { givenById: true, id: true, roundTestId: true, rules: true },
    orderBy: { id: "asc" },
    where: {
      RAW: ({ rules }) => sql`${rules} #>> '{round,roundId}' = ${roundId}::text`,
      roundTestId: { isNotNull: true },
    },
  });

  // What came from a town this school left stays as it was: nobody there reaches it, or changes it, anymore.
  const copies = all.filter(({ rules }) =>
    officeIds.includes(readTestRules(rules).round?.ownerId ?? null),
  );

  const isTheirs = payload !== null && officeIds.includes(payload.round.schoolId);
  const window = isTheirs ? toWindow(payload.round) : null;

  if (!isTheirs || !window || !isForSchool(payload, school.id)) {
    await letGo(db, copies);
    await endJob(db, { isOn: false, now, roundId });
    return copies.length > 0;
  }

  const isOn = !isWindowOver({ ...window, now, timeZone: school.timeZone });
  const places = await listPlaces(db, payload);
  const wanted = new Set(places.map(({ classSubjectId, test }) => `${classSubjectId}:${test.id}`));

  const inserted =
    isOn && places.length > 0
      ? await db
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
                fixed: test.rules.fixed.map(({ at, by, questionId }) => ({ at, by, questionId })),
              } satisfies TestRules),
              title: payload.round.title,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: tables.assignments.id })
      : [];

  // A class that isn't of that grade anymore, or let go of the subject.
  const rows = await db.query.assignments.findMany({
    columns: { classSubjectId: true, givenById: true, id: true, roundTestId: true },
    where: { id: { in: copies.map(({ id }) => id) } },
  });

  const gone = isOn
    ? rows.filter(
        ({ classSubjectId, givenById, roundTestId }) =>
          givenById === null && !wanted.has(`${classSubjectId}:${roundTestId}`),
      )
    : [];

  await letGo(db, gone);

  const left = new Set(gone.map(({ id }) => id));
  const tests = new Map(payload.tests.map((test) => [test.id, test]));
  const changed: boolean[] = [];

  for (const { id: copyId } of rows.filter(({ id }) => !left.has(id))) {
    changed.push(
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await followCopy(db, { copyId, now, payload, school, tests, window }),
    );
  }

  await endJob(db, { isOn, now, roundId });
  return inserted.length + gone.length > 0 || changed.some(Boolean);
}

/** One school's copies made to match, or a town's part handed on. True when a page of the school's people changed. */
export async function matchRound({
  now,
  rowId: roundId,
  schoolId,
}: Followed & { now: Date }): Promise<boolean> {
  const school = await readSchoolFacts(schoolId);

  if (!school) {
    return false;
  }

  if (school.kind === "network") {
    await handOn({ now, rowId: roundId, school, schoolId });
    return false;
  }

  const payload = await findOffice(school, roundId);

  const hasChanged = await workInSchool(schoolId, ({ db }) =>
    matchCopies(db, { now, payload, roundId, school }),
  );

  return hasChanged ?? false;
}

/**
 * The one way a test many classes take reaches a class, moves or is put right in one: this school's copies are made
 * to match the round as its office has it now. Doing it twice, or two at once, changes nothing more.
 */
export async function followRound(owed: Followed & { now: Date }): Promise<void> {
  const { schoolId } = owed;

  if (await matchRound(owed)) {
    revalidateCacheTags(SHOWN.map((area) => getSchoolTag({ area, schoolId })));
  }
}

/** A class is new, has another subject or another grade: it may have a test to take before its last day. */
export async function followRoundsAgain(db: SchoolsDb, now: Date): Promise<void> {
  await db
    .update(tables.schoolDues)
    .set({ dueAt: now, tries: 0 })
    .where(matching.schoolDues({ dueAt: { gt: now }, kind: KIND }));
}

export function hasRoundsToFollow(now: Date): Promise<boolean> {
  return hasDueSchoolWork({ kind: KIND, now });
}

const MOST_AT_ONCE = 50;

/** What's owed now, in every school. A town's part owes more, so it's asked until there's nothing. */
export async function takeRoundsToFollow(now: Date): Promise<Followed[]> {
  const taken = await takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });
  return taken.map(({ rowId, schoolId }) => ({ rowId, schoolId }));
}
