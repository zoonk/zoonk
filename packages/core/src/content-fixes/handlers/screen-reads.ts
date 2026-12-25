import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { loadLessonDataTables } from "../../library/data-tables/load-data-tables";
import { reconcileLessonReviewFlags } from "../../library/sources/content-review-flags";
import { type Json } from "../_utils/resolved-change";
import { redrawTableReads } from "./screen-content";

export async function redrawScreenReads(
  tx: TransactionClient,
  { content, stepId }: { content: Json; stepId: string },
) {
  const step = foundRow(
    await tx.query.steps.findFirst({
      columns: { content: true, lessonId: true, sourceId: true },
      where: { id: stepId },
      with: { sources: { columns: { contentHash: true, sourceId: true } } },
    }),
  );

  const reads = redrawTableReads({
    after: content,
    before: step.content,
    citedSourceId: step.sourceId,
    reads: step.sources,
    tables: await loadLessonDataTables(step.lessonId, tx),
  });

  await tx.delete(tables.stepSources).where(eq(tables.stepSources.stepId, stepId));

  if (reads.length > 0) {
    await tx.insert(tables.stepSources).values(reads.map((read) => ({ ...read, stepId })));
  }

  await reconcileLessonReviewFlags(tx, step.lessonId);
}
