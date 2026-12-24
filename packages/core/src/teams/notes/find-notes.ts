import "server-only";
import { type TeamsNote, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { systemDb } from "../access/system-db";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { readToday } from "../people/_utils/read-today";
import { findSharedDay } from "../work/same-without-anyone";

/** "This isn't how we do it." A question about a course has a page of its own (`required/questions.ts`). */
const WRONG = { kind: "wrong" as const };

/** A note whose name was left off is nobody's, whoever opens it. */
export type OpenedNote = Omit<TeamsNote, "fromId"> & { from: string | null; to: string | null };

type Asker = Pick<TeamsActor, "organizationId" | "personId">;

/**
 * The notes sent to this person, the oldest first: all that wait, or one by its id. Whoever wrote one was told who
 * reads it, so nobody else does, whatever they are there.
 */
export async function findNotes(
  tx: TransactionClient,
  { actor, noteId }: { actor: Asker; noteId?: string },
): Promise<OpenedNote[]> {
  const notes = await systemDb(tx, actor.organizationId).teamsNote.findMany({
    include: { from: { select: { name: true } }, to: { select: { name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { ...WRONG, toId: actor.personId, ...(noteId ? { id: noteId } : { answeredAt: null }) },
  });

  return notes.map(({ from, fromId: _fromId, to, ...note }) => ({
    ...note,
    from: note.showsName ? from.name : null,
    to: to?.name ?? null,
  }));
}

/**
 * What people wrote when a course ended, for whoever keeps it right and whoever runs the company. Each sentence
 * waits until five people or more finished in its days, and leaves without a name, a day or the order they came in.
 */
export async function findFeedback(
  tx: TransactionClient,
  {
    actor,
    keeperId,
    now,
    trainingId,
  }: {
    actor: Pick<TeamsActor, "leads" | "organizationId" | "personId" | "role" | "seesNames">;
    keeperId: string | null;
    now: Date;
    trainingId: string;
  },
): Promise<string[]> {
  const isTheirs = keeperId === actor.personId || holdsNeed(actor, "runs");

  // Somebody's sentence can name a colleague.
  if (!isTheirs || !actor.seesNames) {
    return [];
  }

  const db = systemDb(tx, actor.organizationId);
  const { timeZone, today } = await readToday(db, now);

  const [works, notes] = await Promise.all([
    db.teamsWork.findMany({
      select: { doneOn: true, personId: true },
      // A day that isn't over could still bring one more, alone.
      where: { doneOn: { lt: today }, kind: "training", trainingId },
    }),
    db.teamsNote.findMany({
      select: { createdAt: true, words: true },
      where: { kind: "feedback", trainingId },
    }),
  ]);

  const until = findSharedDay(
    works.flatMap(({ doneOn, personId }) => (doneOn ? [{ day: doneOn, personId }] : [])),
  );

  if (!until) {
    return [];
  }

  const shown = notes
    .filter(({ createdAt }) => getDateInTimeZone({ date: createdAt, timeZone }) <= until)
    .map(({ words }) => words);

  return [...new Set(shown)].toSorted((a, b) => a.localeCompare(b));
}

/** Its photo, for whoever wrote it too. Null for anybody else, as if it had none. */
export async function findNotePhoto(
  tx: TransactionClient,
  { actor, noteId }: { actor: Asker; noteId: string },
): Promise<string | null> {
  const { organizationId, personId } = actor;

  const note = await systemDb(tx, organizationId).teamsNote.findFirst({
    where: { OR: [{ fromId: personId }, { toId: personId }], id: noteId },
  });

  return note?.photoUrl ?? null;
}

/** Keeps what somebody wrote about a whole course. The same press sent twice is one note, and answers false. */
export async function saveWrongNote(
  tx: TransactionClient,
  {
    organizationId,
    ...note
  }: {
    fromId: string;
    id: string;
    organizationId: string;
    toId: string;
    trainingId: string;
    words: string;
  },
): Promise<boolean> {
  const { count } = await systemDb(tx, organizationId).teamsNote.createMany({
    data: [{ ...note, ...WRONG }],
    skipDuplicates: true,
  });

  return count > 0;
}

/** Saves an answer once. Null when somebody else answered first. */
export async function saveNoteAnswer(
  tx: TransactionClient,
  {
    answer,
    now,
    noteId,
    organizationId,
  }: { answer: string; noteId: string; now: Date; organizationId: string },
): Promise<TeamsNote | null> {
  const db = systemDb(tx, organizationId);

  const { count } = await db.teamsNote.updateMany({
    data: { answer, answeredAt: now },
    where: { ...WRONG, answeredAt: null, id: noteId },
  });

  return count > 0 ? db.teamsNote.findFirst({ where: { id: noteId } }) : null;
}

/** Whoever keeps a course right hears about it, or an owner when nobody does. */
export async function findKeeper(
  tx: TransactionClient,
  { keeperId, organizationId }: { keeperId: string | null; organizationId: string },
): Promise<{ id: string; name: string } | null> {
  const db = systemDb(tx, organizationId);
  const working = { approvedAt: { not: null }, leftOn: null };

  const keeper = keeperId
    ? await db.teamsPerson.findFirst({ where: { ...working, id: keeperId } })
    : null;

  return (
    keeper ??
    db.teamsPerson.findFirst({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      where: { ...working, role: "owns" },
    })
  );
}
