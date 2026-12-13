import { type StudySessionBlock, prisma } from "@zoonk/db";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { readBlockPayload } from "../../sessions/block-payload";

export async function readActiveLearnBlocks(
  userId: string,
  goalId: string,
): Promise<ActiveLearnBlock[]> {
  const blocks = await prisma.studySessionBlock.findMany({
    orderBy: { startedAt: "desc" },
    select: { kind: true, lessonId: true, payload: true, status: true },
    where: { kind: "learn", session: { goalId, userId }, status: "active" },
  });

  return listActiveLearnBlocks(blocks);
}

function listActiveLearnBlocks(
  blocks: readonly Pick<StudySessionBlock, "kind" | "lessonId" | "payload" | "status">[],
): ActiveLearnBlock[] {
  return blocks
    .filter((block) => block.kind === "learn" && block.status === "active")
    .map((block) => ({ lessonId: block.lessonId, planItemId: readBlockPayload(block).planItemId }));
}
