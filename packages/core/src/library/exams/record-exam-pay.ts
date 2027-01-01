import "server-only";
import { db, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { type LookedUpPay } from "./looked-up-pay";
import { type ExamPayLookup } from "./research-exam-pay";

/**
 * Internal workflow bridge: the lookup must come from the run that read the notice. Nothing is
 * written once a newer version of the notice was read, whose pay the next check looks up.
 */
export async function recordExamPay({
  examBlueprintId,
  jobs,
  sourceHash,
}: ExamPayLookup): Promise<void> {
  const now = new Date();
  const pay: LookedUpPay = { checkedAt: now.toISOString(), jobs };

  await db.execute(sql`
    UPDATE exam_blueprints
    SET edition = jsonb_set(edition, '{pay}', ${JSON.stringify(pay)}::jsonb), updated_at = ${now}
    WHERE id = ${examBlueprintId}::uuid
      AND edition->>'sourceHash' IS NOT DISTINCT FROM ${sourceHash}::text
  `);

  revalidateCourseContent([getExamBlueprintCacheTag(examBlueprintId)]);
}
