import "server-only";
import { prisma } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/** What a change can owe. `rowId` names the row the work is about, which it reads again when it runs. */
type SchoolDueKind =
  /** A school whose time to take its records is ending, to delete it. */
  | "deleteSchool"
  /** A student whose family asked us to forget them. */
  | "forgetChild"
  /** A first draft of one student's report comment, which a teacher asked for. */
  | "draftComment"
  /** A list somebody brought, once it can no longer be undone. */
  | "forgetList"
  /** A message somebody reads in another language, to translate before it goes. */
  | "prepareMessage"
  /** A text a student handed in, for a first read before their teacher's. */
  | "readWriting"
  /** A family that didn't know their child was away, until someone writes where the child is. */
  | "raiseAlarm"
  /** One person's copy of a message, to send or to look after until it's opened. */
  | "sendDelivery"
  /** A term's results a family may see now, to tell them once. */
  | "tellReport"
  /** An absence nobody explained, to tell the adults who may know. */
  | "tellAbsence"
  /** A student who needs a person, to tell whoever the school named. */
  | "tellHelpers"
  /** A class's subject took a course nobody has written. */
  | "writeCourse"
  /** A class was planned on an official item nobody has written. */
  | "writeItem"
  /** A lesson of the school's own, from a file one of its teachers brought. */
  | "writeOwnLesson";

type Work = { kind: SchoolDueKind; rowId: string };

export type TakenWork = Work & { schoolId: string; tries: number };

/** Written in the transaction of the change that owes it, so neither is ever there without the other. */
export async function oweSchoolWork(
  db: SchoolsDb,
  { dueAt, ...work }: Work & { dueAt: Date },
): Promise<void> {
  await db.schoolDue.createMany({ data: { ...work, dueAt }, skipDuplicates: true });
}

/** The same for many rows at once, such as a message's copies. */
export async function oweSchoolWorks(
  db: SchoolsDb,
  { dueAt, kind, rowIds }: { dueAt: Date; kind: SchoolDueKind; rowIds: readonly string[] },
): Promise<void> {
  await db.schoolDue.createMany({
    data: rowIds.map((rowId) => ({ dueAt, kind, rowId })),
    skipDuplicates: true,
  });
}

/** In the transaction that did the work, or that found there was nothing left to do. False when nobody owed it anymore. */
export async function finishSchoolWork(db: SchoolsDb, work: Work): Promise<boolean> {
  const { count } = await db.schoolDue.deleteMany({ where: work });
  return count > 0;
}

/** Looks again at that time, when the work isn't over yet. */
export async function delaySchoolWork(
  db: SchoolsDb,
  { dueAt, ...work }: Work & { dueAt: Date },
): Promise<void> {
  await db.schoolDue.updateMany({ data: { dueAt, tries: 0 }, where: work });
}

/** Whether a sweep has anything to take, so nothing starts for nothing. */
export async function hasDueSchoolWork({
  kind,
  now,
}: {
  kind: SchoolDueKind;
  now: Date;
}): Promise<boolean> {
  return (await prisma.schoolDue.count({ take: 1, where: { dueAt: { lte: now }, kind } })) > 0;
}

/**
 * The one way a sweep finds its kind of work, in every school at once. Whoever takes a piece has ten minutes for it,
 * and more each time, before another sweep takes it again. Two sweeps never take the same.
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
  return prisma.$queryRaw<TakenWork[]>`
    UPDATE school_dues SET tries = tries + 1, updated_at = ${now}::timestamp,
      due_at = ${now}::timestamp + (tries + 1) * INTERVAL '10 minutes'
    WHERE id IN (
      SELECT id FROM school_dues WHERE kind = ${kind} AND due_at <= ${now}::timestamp ORDER BY due_at LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING school_id AS "schoolId", kind, row_id AS "rowId", tries`;
}
