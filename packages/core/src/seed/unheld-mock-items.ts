import { prisma } from "@zoonk/db";
import { SEEDED_MOCK_RUN_ID } from "./persona-run-id";

/**
 * A question or written prompt a kept learner's sitting still holds stays, or that sitting couldn't
 * load it: a question by its use, a prompt by the admission that showed it.
 */
export async function findUnheldMockItems() {
  const admissions = await prisma.writingAdmission.findMany({ select: { itemIds: true } });

  return {
    id: { notIn: admissions.flatMap(({ itemIds }) => itemIds) },
    mockUses: { none: {} },
    runId: SEEDED_MOCK_RUN_ID,
  };
}
