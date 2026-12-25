import "server-only";
import { type Filter, type TeamsNote, type TransactionClient, asc, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { readToday } from "../people/_utils/read-today";
import { findSharedDay } from "../work/same-without-anyone";

const WRONG = { kind: "wrong" } satisfies Filter<"teamsNotes">;

/** A note whose name was left off is nobody's, whoever opens it. */
export type OpenedNote = Omit<TeamsNote, "fromId"> & { from: string | null; to: string | null };

type Asker = Pick<TeamsActor, "organizationId" | "personId">;

/**
 * The oldest first: all that wait, or one by its id. Whoever wrote one was told who reads it, so nobody else
 * does, whatever they are there.
 */
export async function findNotes(
  tx: TransactionClient,
  { actor, noteId }: { actor: Asker; noteId?: string },
): Promise<OpenedNote[]> {
  const notes = await systemDb(tx, actor.organizationId).query.teamsNotes.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      ...WRONG,
      toId: actor.personId,
      ...(noteId ? { id: noteId } : { answeredAt: { isNull: true } }),
    },
    with: { from: { columns: { name: true } }, to: { columns: { name: true } } },
  });

  return notes.map(({ from, fromId: _fromId, to, ...note }) => ({
    ...note,
    from: note.showsName ? from.name : null,
    to: to?.name ?? null,
  }));
}

/**
 * For whoever keeps the course right and whoever runs the company. Each sentence waits until five people or
 * more finished in its days, and leaves without a name, a day or the order they came in.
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
    db.query.teamsWorks.findMany({
      columns: { doneOn: true, personId: true },
      where: { doneOn: { lt: today }, kind: "training", trainingId },
    }),
    db.query.teamsNotes.findMany({
      columns: { createdAt: true, words: true },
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

/** For whoever wrote it too. Null for anybody else, as if it had none. */
export async function findNotePhoto(
  tx: TransactionClient,
  { actor, noteId }: { actor: Asker; noteId: string },
): Promise<string | null> {
  const { organizationId, personId } = actor;

  const note = await systemDb(tx, organizationId).query.teamsNotes.findFirst({
    where: { OR: [{ fromId: personId }, { toId: personId }], id: noteId },
  });

  return note?.photoUrl ?? null;
}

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
  const count =
    (
      await systemDb(tx, organizationId)
        .insert(tables.teamsNotes)
        .values([{ ...note, ...WRONG }])
        .onConflictDoNothing()
    ).rowCount ?? 0;

  return count > 0;
}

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

  const count =
    (
      await db
        .update(tables.teamsNotes)
        .set({ answer, answeredAt: now })
        .where(matching.teamsNotes({ ...WRONG, answeredAt: { isNull: true }, id: noteId }))
    ).rowCount ?? 0;

  const saved = count > 0 ? await db.query.teamsNotes.findFirst({ where: { id: noteId } }) : null;

  return saved ?? null;
}

export async function findKeeper(
  tx: TransactionClient,
  { keeperId, organizationId }: { keeperId: string | null; organizationId: string },
): Promise<{ id: string; name: string } | null> {
  const db = systemDb(tx, organizationId);

  const working = {
    approvedAt: { isNotNull: true },
    leftOn: { isNull: true },
  } satisfies Filter<"teamsPeople">;

  const keeper = keeperId
    ? await db.query.teamsPeople.findFirst({ where: { ...working, id: keeperId } })
    : null;

  const owner = keeper
    ? null
    : await db.query.teamsPeople.findFirst({
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { ...working, role: "owns" },
      });

  return keeper ?? owner ?? null;
}
