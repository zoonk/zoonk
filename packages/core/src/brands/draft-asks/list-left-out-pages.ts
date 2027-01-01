import "server-only";
import { findAsk } from "./_utils/draft-ask-row";
import { type DraftReport } from "./contract";

export type LeftOutPage = DraftReport["pages"][number];

/**
 * The pages a suggested course has no lesson from, but for the ones someone added since. The course
 * goes by the id of the ask that suggested it.
 */
export async function listLeftOutPages({
  courseId,
  organizationId,
  usedIds,
}: {
  courseId: string;
  organizationId: string;
  /** The pages its lessons are from. */
  usedIds: readonly string[];
}): Promise<LeftOutPage[]> {
  const ask = await findAsk({ id: courseId, organizationId });
  return (ask?.report?.pages ?? []).filter(({ id }) => !usedIds.includes(id));
}
