import { type Filter, db } from "@zoonk/db";
import { SEEDED_MOCK_RUN_ID } from "./persona-run-id";

/**
 * A question or written prompt a kept learner's sitting still holds stays, or that sitting couldn't
 * load it: a question by its use, a prompt by the admission that showed it.
 */
export async function findUnheldMockItems() {
  const admissions = await db.query.writingAdmissions.findMany({ columns: { itemIds: true } });

  return {
    id: { notIn: admissions.flatMap(({ itemIds }) => itemIds) },
    mockUses: false,
    runId: SEEDED_MOCK_RUN_ID,
  } satisfies Filter<"items">;
}
