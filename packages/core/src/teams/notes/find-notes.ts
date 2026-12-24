import "server-only";
import { type TeamsNote, type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { type TeamsActor } from "../access/teams-actor";

/** What waits for an answer. What somebody said when a course ended asks for none. */
const ASKS = { kind: { in: ["question", "wrong"] as TeamsNote["kind"][] } };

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
    where: { ...ASKS, toId: actor.personId, ...(noteId ? { id: noteId } : { answeredAt: null }) },
  });

  return notes.map(({ from, fromId: _fromId, to, ...note }) => ({
    ...note,
    from: note.showsName ? from.name : null,
    to: to?.name ?? null,
  }));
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
    where: { answeredAt: null, id: noteId },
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
