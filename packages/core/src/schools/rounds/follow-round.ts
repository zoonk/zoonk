import "server-only";
import { type TestRound, matching, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts, listSchoolIdsIn, readSchoolFacts } from "../access/school-facts";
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
import { isWindowOver } from "../tests/may-read-results";
import { readTestRules } from "../tests/test-rules";
import { type GivenRound, type RoundWindow, addCopies, followCopy, letGo } from "./follow-copy";
import { readRoundTests } from "./hold-round";
import { listPlaces } from "./list-places";

const KIND = "followRound";
const SHOWN = ["learning", "marks", "teaching", "work"] as const;

type Followed = Pick<TakenWork, "rowId" | "schoolId">;

/** What an office gives now, as its own records say it. Null once it's gone. */
function readGiven(officeId: string, roundId: string): Promise<GivenRound | null> {
  return workInSchool(officeId, async ({ db }) => {
    const round = await db.query.testRounds.findFirst({ where: { id: roundId } });
    return round ? { round, tests: await readRoundTests(db, roundId) } : null;
  });
}

/** Its first and last day. Null for one that isn't given. */
function toWindow(round: TestRound | undefined): RoundWindow | null {
  return round?.givenAt && round.firstDay && round.lastDay
    ? { firstDay: toIsoDay(round.firstDay), lastDay: toIsoDay(round.lastDay) }
    : null;
}

/** When it's owed, which moves each time somebody owes it again. */
async function readJob(db: SchoolsDb, roundId: string, lock = sql``): Promise<string | null> {
  const { rows } = await db.execute<{ dueAt: string }>(sql`
    SELECT due_at::text AS "dueAt" FROM school_dues
    WHERE kind = ${KIND} AND row_id = ${roundId}::uuid ${lock}`);

  return rows[0]?.dueAt ?? null;
}

/**
 * The job itself, held from its first moment. A class or a round that changes meanwhile waits here, and owes it
 * again after: what this run couldn't have seen is never lost.
 */
function holdJob(db: SchoolsDb, roundId: string): Promise<string | null> {
  return readJob(db, roundId, sql`FOR UPDATE`);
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
  const before = await readGiven(school.id, rowId);

  for (const id of await listSchoolIdsIn(school.id)) {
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

/** Whose round it is, for this school now: its own, or the town's it's in at this very moment. */
async function findOffice(school: SchoolFacts, roundId: string): Promise<GivenRound | null> {
  const own = await readGiven(school.id, roundId);
  return own ?? (school.parentId ? readGiven(school.parentId, roundId) : null);
}

function isForSchool({ round: { forSchoolIds, givenAt } }: GivenRound, schoolId: string): boolean {
  return givenAt !== null && (forSchoolIds.length === 0 || forSchoolIds.includes(schoolId));
}

/** Everything one school owes a round, in one transaction. True when a page of its people changed. */
async function matchCopies(
  db: SchoolsDb,
  {
    now,
    owedAt,
    payload,
    roundId,
    school,
  }: {
    now: Date;
    /** As it was before `payload` was read. */
    owedAt: string | null;
    payload: GivenRound | null;
    roundId: string;
    school: SchoolFacts;
  },
): Promise<boolean> {
  // Its office moved on after `payload` was read, so this is owed again and stays so.
  const isOwedAgain = (await holdJob(db, roundId)) !== owedAt;
  const end = (isOn: boolean) => (isOwedAgain ? null : endJob(db, { isOn, now, roundId }));

  // Held as it is now: a school that left its town meanwhile gets nothing more from it.
  const [held] = (
    await db.execute<{ parentId: string | null }>(sql`
    SELECT parent_id AS "parentId" FROM schools WHERE id = ${school.id}::uuid FOR SHARE`)
  ).rows;

  const officeIds = new Set([school.id, held?.parentId ?? null]);

  const all = await db.query.assignments.findMany({
    columns: { classSubjectId: true, givenById: true, id: true, roundTestId: true, rules: true },
    orderBy: { id: "asc" },
    where: {
      RAW: ({ rules }) => sql`${rules} #>> '{round,roundId}' = ${roundId}::text`,
      roundTestId: { isNotNull: true },
    },
  });

  // What came from a town this school left stays as it was: nobody there reaches it, or changes it, anymore.
  const copies = all.filter(({ rules }) =>
    officeIds.has(readTestRules(rules).round?.ownerId ?? null),
  );

  const isTheirs = payload !== null && officeIds.has(payload.round.schoolId);
  const window = isTheirs ? toWindow(payload.round) : null;

  if (!isTheirs || !window || !isForSchool(payload, school.id)) {
    await letGo(db, copies);
    await end(false);
    return copies.length > 0;
  }

  const isOn = !isWindowOver({ ...window, now, timeZone: school.timeZone });
  const places = isOn ? await listPlaces(db, payload) : [];
  const added = await addCopies(db, { payload, places, window });
  const wanted = new Set(places.map(({ classSubjectId, test }) => `${classSubjectId}:${test.id}`));

  // A class that isn't of that grade anymore, or let go of the subject.
  const gone = isOn
    ? copies.filter(
        ({ classSubjectId, givenById, roundTestId }) =>
          givenById === null && !wanted.has(`${classSubjectId}:${roundTestId}`),
      )
    : [];

  await letGo(db, gone);

  const left = new Set(gone.map(({ id }) => id));
  const tests = new Map(payload.tests.map((test) => [test.id, test]));
  const changed: boolean[] = [];

  for (const { id: copyId } of copies.filter(({ id }) => !left.has(id))) {
    changed.push(
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await followCopy(db, { copyId, now, payload, school, tests, window }),
    );
  }

  await end(isOn);
  return added + gone.length > 0 || changed.some(Boolean);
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

  const owedAt = await workInSchool(schoolId, ({ db }) => readJob(db, roundId));
  const payload = await findOffice(school, roundId);

  const hasChanged = await workInSchool(schoolId, ({ db }) =>
    matchCopies(db, { now, owedAt, payload, roundId, school }),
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
