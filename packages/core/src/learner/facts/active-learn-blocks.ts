import { db } from "@zoonk/db";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { readBlockPayload } from "../../sessions/block-payload";

export async function readActiveLearnBlocks(
  userId: string,
  goalId: string,
): Promise<(ActiveLearnBlock & { startedAt: Date | null })[]> {
  const blocks = await db.query.studySessionBlocks.findMany({
    columns: { lessonId: true, payload: true, startedAt: true },
    orderBy: { startedAt: "desc" },
    where: { kind: "learn", session: { goalId, userId }, status: "active" },
  });

  return blocks.map((block) => ({
    lessonId: block.lessonId,
    planItemId: readBlockPayload(block).planItemId,
    startedAt: block.startedAt,
  }));
}
