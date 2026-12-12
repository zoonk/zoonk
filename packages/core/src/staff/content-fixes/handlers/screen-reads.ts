import { type TransactionClient } from "@zoonk/db";
import { loadLessonDataTables } from "../../../library/data-tables/load-data-tables";
import { reconcileLessonReviewFlags } from "../../../library/sources/content-review-flags";
import { type Json } from "../_utils/resolved-change";
import { redrawTableReads } from "./screen-content";

/** Call before the screen or one of its variants (`changed`) takes its new content. */
export async function redrawScreenReads(
  tx: TransactionClient,
  { changed, stepId }: { changed: { content: Json; id: string }; stepId: string },
) {
  const step = await tx.step.findUniqueOrThrow({
    select: {
      content: true,
      id: true,
      lessonId: true,
      sourceId: true,
      sources: { select: { contentHash: true, sourceId: true } },
      variants: { select: { content: true, id: true } },
    },
    where: { id: stepId },
  });

  const rows = [step, ...step.variants];

  const reads = redrawTableReads({
    after: rows.map((row) => (row.id === changed.id ? changed.content : row.content)),
    before: rows.map(({ content }) => content),
    citedSourceId: step.sourceId,
    reads: step.sources,
    tables: await loadLessonDataTables(step.lessonId, tx),
  });

  await tx.stepSource.deleteMany({ where: { stepId } });
  await tx.stepSource.createMany({ data: reads.map((read) => ({ ...read, stepId })) });
  await reconcileLessonReviewFlags(tx, step.lessonId);
}
