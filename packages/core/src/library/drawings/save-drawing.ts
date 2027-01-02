import "server-only";
import { randomUUID } from "node:crypto";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { type DrawingBook } from "./drawing-contract";

/** A drawing its screens already name by its id. */
export type DrawingToSave = {
  book: DrawingBook;
  icons: Readonly<Record<string, string>>;
  id: string;
  lookedAt?: Date;
  parts: DrawingParts | null;
  program: string;
  provenance: LibraryProvenance;
  words: DrawnLesson;
};

export async function saveDrawing(
  tx: TransactionClient,
  { drawing: { provenance, ...row }, lessonId }: { drawing: DrawingToSave; lessonId: string },
): Promise<void> {
  await tx
    .insert(tables.lessonDrawings)
    .values({ ...row, ...toProvenanceData(provenance), lessonId });
}

/** With the screens on it, which move to another lesson before theirs is deleted. */
export async function moveDrawings(
  tx: TransactionClient,
  { from, to }: { from: string; to: string },
): Promise<void> {
  await tx
    .update(tables.lessonDrawings)
    .set({ lessonId: to })
    .where(eq(tables.lessonDrawings.lessonId, from));
}

/**
 * A drawing goes with its lesson's last screen, so a copy of the lesson takes one of its own. Answers with each new
 * drawing's id by the lesson it's for and the id the copied screens name.
 */
export async function copyDrawings(
  tx: TransactionClient,
  copies: readonly { drawingId: string; lessonId: string }[],
): Promise<(copy: { drawingId: string; lessonId: string }) => string | undefined> {
  const drawings =
    copies.length > 0
      ? await tx.query.lessonDrawings.findMany({
          where: { id: { in: copies.map(({ drawingId }) => drawingId) } },
        })
      : [];

  const byId = new Map(drawings.map((drawing) => [drawing.id, drawing]));
  const toKey = ({ drawingId, lessonId }: (typeof copies)[number]) => `${lessonId}:${drawingId}`;

  const rows = copies.flatMap((copy) => {
    const drawing = byId.get(copy.drawingId);
    const { lessonId } = copy;
    return drawing ? [{ key: toKey(copy), row: { ...drawing, id: randomUUID(), lessonId } }] : [];
  });

  if (rows.length > 0) {
    await tx.insert(tables.lessonDrawings).values(rows.map(({ row }) => row));
  }

  const ids = new Map(rows.map(({ key, row }) => [key, row.id]));
  return (copy) => ids.get(toKey(copy));
}
