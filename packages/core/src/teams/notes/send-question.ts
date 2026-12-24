import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";

export async function sendQuestion(
  tx: TransactionClient,
  {
    organizationId,
    ...note
  }: { fromId: string; organizationId: string; toId: string; trainingId: string; words: string },
): Promise<{ isNew: boolean; noteId: string; to: string } | null> {
  const db = systemDb(tx, organizationId);

  const to = await db.teamsPerson.findFirst({
    where: { approvedAt: { not: null }, id: note.toId, leftOn: null },
  });

  if (!to) {
    return null;
  }

  const { toId, trainingId, words } = note;
  const same = { answeredAt: null, kind: "question" as const, trainingId, words };
  const asked = await db.teamsNote.findFirst({ where: { ...same, toId } });

  if (asked) {
    return { isNew: false, noteId: asked.id, to: to.name };
  }

  await db.teamsNote.deleteMany({ where: same });
  const { id } = await db.teamsNote.create({ data: { ...note, kind: "question" } });
  return { isNew: true, noteId: id, to: to.name };
}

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
