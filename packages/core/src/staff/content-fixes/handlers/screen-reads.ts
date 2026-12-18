import { type TransactionClient } from "@zoonk/db";
import { loadLessonDataTables } from "../../../library/data-tables/load-data-tables";
import { reconcileLessonReviewFlags } from "../../../library/sources/content-review-flags";
import { type Json } from "../_utils/resolved-change";
import { redrawTableReads } from "./screen-content";

export async function redrawScreenReads(
  tx: TransactionClient,
  { content, stepId }: { content: Json; stepId: string },
) {
  const step = await tx.step.findUniqueOrThrow({
    select: {
      content: true,
      lessonId: true,
      sourceId: true,
      sources: { select: { contentHash: true, sourceId: true } },
    },
    where: { id: stepId },
  });

  const reads = redrawTableReads({
    after: content,
    before: step.content,
    citedSourceId: step.sourceId,
    reads: step.sources,
    tables: await loadLessonDataTables(step.lessonId, tx),
  });

  await tx.stepSource.deleteMany({ where: { stepId } });
  await tx.stepSource.createMany({ data: reads.map((read) => ({ ...read, stepId })) });
  await reconcileLessonReviewFlags(tx, step.lessonId);
}
