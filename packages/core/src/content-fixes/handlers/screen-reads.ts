import { type TransactionClient } from "@zoonk/db";
import { loadLessonDataTables } from "../../library/data-tables/load-data-tables";
import { reconcileLessonReviewFlags } from "../../library/sources/content-review-flags";
import { type Json } from "../_utils/resolved-change";
import { redrawTableReads } from "./screen-content";

export async function redrawScreenReads(
  tx: TransactionClient,
  { content, stepId }: { content: Json; stepId: string },
) {
  const step = await tx.orm.public.Step.where({ id: stepId })
    .select("content", "lessonId", "sourceId")
    .include("sources", (sources) => sources.select("contentHash", "sourceId"))
    .firstOrThrow();

  const reads = redrawTableReads({
    after: content,
    before: step.content,
    citedSourceId: step.sourceId,
    reads: step.sources,
    tables: await loadLessonDataTables(step.lessonId, tx),
  });

  await tx.orm.public.StepSource.where({ stepId }).deleteAndCount();
  await tx.orm.public.StepSource.createAndCount(reads.map((read) => ({ ...read, stepId })));
  await reconcileLessonReviewFlags(tx, step.lessonId);
}
