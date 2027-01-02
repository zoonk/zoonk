import "server-only";
import { type Filter, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";

export async function sendQuestion(
  tx: TransactionClient,
  {
    organizationId,
    ...note
  }: { fromId: string; organizationId: string; toId: string; trainingId: string; words: string },
): Promise<{ isNew: boolean; noteId: string; to: string } | null> {
  const db = systemDb(tx, organizationId);

  const to = await db.query.teamsPeople.findFirst({
    where: { approvedAt: { isNotNull: true }, id: note.toId, leftOn: { isNull: true } },
  });

  if (!to) {
    return null;
  }

  const { toId, trainingId, words } = note;

  const same = {
    answeredAt: { isNull: true },
    kind: "question",
    trainingId,
    words,
  } satisfies Filter<"teamsNotes">;

  const asked = await db.query.teamsNotes.findFirst({ where: { ...same, toId } });

  if (asked) {
    return { isNew: false, noteId: asked.id, to: to.name };
  }

  await db.delete(tables.teamsNotes).where(matching.teamsNotes(same));

  const { id } = foundRow(
    await db
      .insert(tables.teamsNotes)
      .values({ ...note, kind: "question" })
      .returning(),
  );

  return { isNew: true, noteId: id, to: to.name };
}

export async function readAsked(
  db: TransactionClient,
  { noteIds, organizationId }: { noteIds: readonly string[]; organizationId: string },
): Promise<Map<string, string>> {
  const notes = await systemDb(db, organizationId).query.teamsNotes.findMany({
    where: { answeredAt: { isNull: true }, id: { in: [...noteIds] } },
    with: { to: { columns: { name: true } } },
  });

  return new Map(notes.flatMap(({ id, to }) => (to ? [[id, to.name] as const] : [])));
}
