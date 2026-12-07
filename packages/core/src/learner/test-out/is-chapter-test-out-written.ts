import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { loadChapterTestOut } from "./get-chapter-test-out";

/**
 * For the run writing a chapter test's questions: whether the learner can start the test now, read
 * the way their test-out page reads it, so a run that wrote only part of what the test needs
 * doesn't count as done. A test with nothing to skip has nothing left to write.
 */
export async function isChapterTestOutWritten({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId: string;
}): Promise<boolean> {
  const goal = isUuid(goalId) ? await prisma.goal.findUnique({ where: { id: goalId } }) : null;

  if (!goal) {
    return false;
  }

  const result = await loadChapterTestOut({ chapterId, goal, userId: goal.userId });

  if (result.status === "nothingToSkip") {
    return true;
  }

  return result.status === "ready" && result.testOut.needsItems.length === 0;
}
