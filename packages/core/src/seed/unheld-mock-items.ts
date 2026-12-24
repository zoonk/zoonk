import { type Filter, and, listOf, prisma } from "@zoonk/db";
import { SEEDED_MOCK_RUN_ID } from "./persona-run-id";

/**
 * A question or written prompt a kept learner's sitting still holds stays, or that sitting couldn't
 * load it: a question by its use, a prompt by the admission that showed it.
 */
export async function findUnheldMockItems(): Promise<Filter<"Item">> {
  const admissions = await prisma.orm.public.WritingAdmission.select("itemIds").all();

  const held = admissions.flatMap(({ itemIds }) => listOf(itemIds));

  return (item) =>
    and(item.id.notIn(held), item.mockUses.none(), item.runId.eq(SEEDED_MOCK_RUN_ID));
}
