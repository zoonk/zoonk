import "server-only";
import { isDeepStrictEqual } from "node:util";
import { db, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { readDocumentHashes } from "../sources/document-hashes";
import { getSharedExamNotice } from "./exam-identity";
import { type LookedUpPay } from "./looked-up-pay";
import { type ExamPayLookup } from "./research-exam-pay";

/**
 * Internal workflow bridge: the lookup must come from the run that read the notice. Nothing is
 * written once one of its documents changed, whose pay the next check looks up.
 */
export async function recordExamPay({ examBlueprintId, ...found }: ExamPayLookup): Promise<void> {
  const notice = await getSharedExamNotice(examBlueprintId);

  if (!notice || !isDeepStrictEqual(await readDocumentHashes(notice.sourceIds), found.documents)) {
    return;
  }

  const now = new Date();
  const pay: LookedUpPay = { checkedAt: now.toISOString(), ...found };

  await db.execute(sql`
    UPDATE exam_blueprints
    SET edition = jsonb_set(edition, '{pay}', ${JSON.stringify(pay)}::jsonb), updated_at = ${now}
    WHERE id = ${examBlueprintId}::uuid
  `);

  revalidateCourseContent([getExamBlueprintCacheTag(examBlueprintId)]);
}
