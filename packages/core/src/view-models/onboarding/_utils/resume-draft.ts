import "server-only";
import { queryRows, sql } from "@zoonk/db";
import { readBrandUnderstanding } from "../../../brands/problems/_utils/read-understanding";
import { parseStoredUnderstanding } from "./stored-understanding";

export type ResumeDraft = { draftId: string; prompt: string };

/** Abandoned drafts beyond the newest few aren't worth offering back. */
const RECENT_DRAFTS = 5;
/** Understood, and waiting for the learner to start the plan or say more. */
const WAITING: ReadonlySet<string> = new Set(["goals", "helps", "unclear"]);

/**
 * The learner's newest draft still waiting for an answer, offered back only while no goal is newer
 * than it or came from it: a newer goal supersedes an abandoned draft, even after archival. A
 * draft's age is when its words were sent: signing up moves its row, which touches `updated_at`.
 */
export async function findResumeDraft(
  userId: string,
  organizationId?: string,
): Promise<ResumeDraft | null> {
  const drafts = await queryRows(
    sql`
    SELECT d.id, d.prompt, d.status, d.understanding
    FROM onboarding_drafts d
    WHERE d.user_id = ${userId}::uuid
      AND d.organization_id IS NOT DISTINCT FROM ${organizationId ?? null}::uuid
      AND NOT EXISTS (
        SELECT 1 FROM goals g
        WHERE g.user_id = d.user_id AND g.organization_id IS NOT DISTINCT FROM d.organization_id
          AND (g.created_at >= d.created_at OR g.details->>'onboardingId' = d.id::text)
      )
    ORDER BY d.created_at DESC
    LIMIT ${RECENT_DRAFTS}`,
    { id: "pg/text@1", prompt: "pg/text@1", status: "pg/text@1", understanding: "pg/jsonb@1" },
  );

  // An understood draft routed elsewhere, such as to an explanation, already has its answer.
  const open = drafts.find((draft) => {
    const view = organizationId
      ? readBrandUnderstanding(draft.understanding)
      : parseStoredUnderstanding(draft.understanding);

    return draft.status !== "understood" || (view && WAITING.has(view.status));
  });

  return open ? { draftId: open.id, prompt: open.prompt } : null;
}
