import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";

/** The one note a question is. Asked of somebody else since, the first one goes. Null when they don't work there. */
export async function sendQuestion(
  tx: TransactionClient,
  {
    organizationId,
    ...note
  }: { fromId: string; organizationId: string; toId: string; trainingId: string; words: string },
): Promise<{ noteId: string; to: string } | null> {
  const db = systemDb(tx, organizationId);

  const to = await db.teamsPerson.findFirst({
    where: { approvedAt: { not: null }, id: note.toId, leftOn: null },
  });

  if (!to) {
    return null;
  }

  await db.teamsNote.deleteMany({
    where: { answeredAt: null, kind: "question", trainingId: note.trainingId, words: note.words },
  });

  const { id } = await db.teamsNote.create({ data: { ...note, kind: "question" } });
  return { noteId: id, to: to.name };
}

/** Whoever was asked each of a course's questions, by the note that asked them. */
export async function readAsked(
  db: TransactionClient,
  { noteIds, organizationId }: { noteIds: readonly string[]; organizationId: string },
): Promise<Map<string, string>> {
  const notes = await systemDb(db, organizationId).teamsNote.findMany({
    include: { to: { select: { name: true } } },
    where: { answeredAt: null, id: { in: [...noteIds] } },
  });

  return new Map(notes.flatMap(({ id, to }) => (to ? [[id, to.name] as const] : [])));
}
