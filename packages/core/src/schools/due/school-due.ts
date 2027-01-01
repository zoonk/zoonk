import "server-only";
import { type SchoolDue, db, gt, matching, sql, tables } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { chunk } from "@zoonk/utils/chunk";
import { type SchoolsDb } from "../access/in-schools";
import { ROWS_A_WRITE } from "./rows-a-write";

/** One for each age, since one school may ask for two of one skill's. */
export type QuestionsKind = `writeQuestions:${ContentStage | "everyoneElse"}`;

/** What a change can owe. `rowId` names the row the work is about, which it reads again when it runs. */
type SchoolDueKind =
  /** A school whose time to take its records is ending, to delete it. */
  | "deleteSchool"
  /** A test many classes take, whose copies in a school have to match it. Looked at again each day until its last. */
  | "followRound"
  /** A student whose family asked us to forget them. */
  | "forgetChild"
  /** A first draft of one student's report comment, which a teacher asked for. */
  | "draftComment"
  /** A list somebody brought, once it can no longer be undone. */
  | "forgetList"
  /** A curriculum the school brought, whose topics want a short name and a picture. */
  | "nameTopics"
  /** A message somebody reads in another language, to translate before it goes. */
  | "prepareMessage"
  /** A text a student handed in, for a first read before their teacher's. */
  | "readWriting"
  /** A family's message nobody opened, to remind one of the people it went to. */
  | "remindReader"
  /** A family that didn't know their child was away, until someone writes where the child is. */
  | "raiseAlarm"
  /** One person's copy of a message, to send or to look after until it's opened. */
  | "sendDelivery"
  /** The same for a child who isn't at school, which no other message may hold up. */
  | "sendUrgent"
  /** A student's own email, to tell them where to log in with it. */
  | "sendWayIn"
  /** A phone or address a family added, to tell the ones they had. */
  | "tellNewContact"
  /** A class's subject whose answers moved, to count its grades again for whoever reads the school from above. */
  | "tallyResults"
  /** A term's results a family may see now, to tell them once. */
  | "tellReport"
  /** How a year ended, once a family may see it, to tell them it's there. */
  | "tellYear"
  /** An absence nobody explained, to tell the adults who may know. */
  | "tellAbsence"
  /** A student who needs a person, to tell whoever the school named. */
  | "tellHelpers"
  /** What a family wrote about an absence, to tell the office once that there's something to read. */
  | "tellWords"
  /** Words a model read, for another to look for a student who needs a person. */
  | "watchWords"
  /** A class's subject took a course nobody has written. */
  | "writeCourse"
  /** A class was planned on an official item nobody has written. */
  | "writeItem"
  /** A lesson of the school's own, from a file one of its teachers brought. */
  | "writeLanguageLesson"
  | "writeOwnLesson"
  /** Questions on a skill, or a topic with none yet, for readers of one age. */
  | QuestionsKind;

/** What a missing child waits on. A worker that dies gives it back sooner than the next minute's look. */
const URGENT = new Set<SchoolDueKind>(["raiseAlarm", "sendUrgent", "tellAbsence", "tellWords"]);

type Work = { kind: SchoolDueKind; rowId: string };

export type TakenWork = Work & { schoolId: string; tries: number };

/** Written in the transaction of the change that owes it, so neither is ever there without the other. */
export async function oweSchoolWork(
  client: SchoolsDb,
  { dueAt, ...work }: Work & { dueAt: Date },
): Promise<void> {
  await client
    .insert(tables.schoolDues)
    .values({ ...work, dueAt })
    .onConflictDoNothing();
}

/** The same for many rows at once, such as a message's copies. */
export async function oweSchoolWorks(
  client: Pick<SchoolsDb, "insert">,
  { dueAt, kind, rowIds }: { dueAt: Date; kind: SchoolDueKind; rowIds: readonly string[] },
): Promise<void> {
  for (const some of chunk(rowIds, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await client
      .insert(tables.schoolDues)
      .values(some.map((rowId) => ({ dueAt, kind, rowId })))
      .onConflictDoNothing();
  }
}

/**
 * The same for what can't wait anymore: one that was to be looked at later is taken now. One that somebody is just
 * ending is waited for and owed again, since what it did may not have seen this change.
 */
export async function hurrySchoolWorks(
  client: SchoolsDb,
  { dueAt, kind, rowIds }: { dueAt: Date; kind: SchoolDueKind; rowIds: readonly string[] },
): Promise<void> {
  const { schoolDues } = tables;

  for (const some of chunk([...new Set(rowIds)], ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await client
      .insert(schoolDues)
      .values(some.map((rowId) => ({ dueAt, kind, rowId })))
      .onConflictDoUpdate({
        set: { dueAt, tries: 0 },
        setWhere: gt(schoolDues.dueAt, dueAt),
        target: [schoolDues.schoolId, schoolDues.kind, schoolDues.rowId],
      });
  }
}

/** In the transaction that did the work, or that found there was nothing left to do. False when nobody owed it anymore. */
export async function finishSchoolWork(client: SchoolsDb, work: Work): Promise<boolean> {
  const count =
    (await client.delete(tables.schoolDues).where(matching.schoolDues(work))).rowCount ?? 0;

  return count > 0;
}

/** Past its last check: only a deletion says so, and a hold for what it deletes is refused from here on. */
export async function beginSchoolWork(
  client: SchoolsDb,
  { now, ...work }: Work & { now: Date },
): Promise<void> {
  await client
    .update(tables.schoolDues)
    .set({ begunAt: now })
    .where(matching.schoolDues({ ...work, begunAt: { isNull: true } }));
}

/** What had begun when a backup was made, in every school. */
export function listBegunSchoolWork(): Promise<Pick<SchoolDue, "kind" | "rowId" | "schoolId">[]> {
  return db.query.schoolDues.findMany({
    orderBy: { begunAt: "asc" },
    where: { begunAt: { isNotNull: true } },
  });
}

/** Looks again at that time, when the work isn't over yet. */
export async function delaySchoolWork(
  client: SchoolsDb,
  { dueAt, ...work }: Work & { dueAt: Date },
): Promise<void> {
  await client
    .update(tables.schoolDues)
    .set({ begunAt: null, dueAt, tries: 0 })
    .where(matching.schoolDues(work));
}

/** Whether a sweep has anything to take, so nothing starts for nothing. */
export async function hasDueSchoolWork({
  kind,
  now,
}: {
  kind: SchoolDueKind;
  now: Date;
}): Promise<boolean> {
  const due = await db.query.schoolDues.findFirst({
    columns: { id: true },
    where: { dueAt: { lte: now }, kind },
  });

  return due !== undefined;
}

/**
 * The one way a sweep finds its kind of work, in every school at once. Whoever takes a piece has ten minutes for it,
 * and more each time, before another sweep takes it again. What's urgent has one minute, so it's out again within
 * two. Two sweeps never take the same.
 */
export function takeDueSchoolWork({
  kind,
  limit,
  now,
}: {
  kind: SchoolDueKind;
  limit: number;
  now: Date;
}): Promise<TakenWork[]> {
  return db
    .execute<TakenWork>(sql`
    UPDATE school_dues SET tries = tries + 1, updated_at = ${now}::timestamp,
      due_at = ${now}::timestamp + CASE WHEN ${URGENT.has(kind)} THEN INTERVAL '1 minute'
        ELSE (tries + 1) * INTERVAL '10 minutes' END
    WHERE id IN (
      SELECT id FROM school_dues WHERE kind = ${kind} AND due_at <= ${now}::timestamp ORDER BY due_at LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING school_id AS "schoolId", kind, row_id AS "rowId", tries`)
    .then(({ rows }) => rows);
}
