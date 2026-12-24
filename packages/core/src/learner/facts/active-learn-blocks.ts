import { type StudySessionBlock, and, prisma } from "@zoonk/db";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { readBlockPayload } from "../../sessions/block-payload";

export async function readActiveLearnBlocks(
  userId: string,
  goalId: string,
): Promise<ActiveLearnBlock[]> {
  const blocks = await prisma.orm.public.StudySessionBlock.where((row) =>
    and(
      row.kind.eq("learn"),
      row.session.some((entry) => and(entry.goalId.eq(goalId), entry.userId.eq(userId))),
      row.status.eq("active"),
    ),
  )
    .orderBy((row) => row.startedAt.desc())
    .select("kind", "lessonId", "payload", "status")
    .all();

  return listActiveLearnBlocks(blocks);
}

function listActiveLearnBlocks(
  blocks: readonly Pick<StudySessionBlock, "kind" | "lessonId" | "payload" | "status">[],
): ActiveLearnBlock[] {
  return blocks
    .filter((block) => block.kind === "learn" && block.status === "active")
    .map((block) => ({ lessonId: block.lessonId, planItemId: readBlockPayload(block).planItemId }));
}
