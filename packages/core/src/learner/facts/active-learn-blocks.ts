import { type StudySessionBlock, db } from "@zoonk/db";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { readBlockPayload } from "../../sessions/block-payload";

export async function readActiveLearnBlocks(
  userId: string,
  goalId: string,
): Promise<ActiveLearnBlock[]> {
  const blocks = await db.query.studySessionBlocks.findMany({
    columns: { kind: true, lessonId: true, payload: true, status: true },
    orderBy: { startedAt: "desc" },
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
