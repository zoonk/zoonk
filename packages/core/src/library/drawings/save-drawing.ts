import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";

/** A drawing its screens already name by its id. */
export type DrawingToSave = {
  book: object;
  icons: Readonly<Record<string, string>>;
  id: string;
  program: string;
  provenance: LibraryProvenance;
};

export async function saveDrawing(
  tx: TransactionClient,
  { drawing: { provenance, ...row }, lessonId }: { drawing: DrawingToSave; lessonId: string },
): Promise<void> {
  await tx
    .insert(tables.lessonDrawings)
    .values({ ...row, ...toProvenanceData(provenance), lessonId });
}
