import "server-only";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type TransactionClient, tables } from "@zoonk/db";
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
