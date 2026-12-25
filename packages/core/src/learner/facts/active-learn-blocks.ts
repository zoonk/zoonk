import { prisma } from "@zoonk/db";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { readBlockPayload } from "../../sessions/block-payload";

export async function readActiveLearnBlocks(
  userId: string,
  goalId: string,
): Promise<ActiveLearnBlock[]> {
  const blocks = await prisma.studySessionBlock.findMany({
    orderBy: { startedAt: "desc" },
    select: { lessonId: true, payload: true },
    where: { kind: "learn", session: { goalId, userId }, status: "active" },
  });

  return blocks.map((block) => ({
    lessonId: block.lessonId,
    planItemId: readBlockPayload(block).planItemId,
  }));
}
