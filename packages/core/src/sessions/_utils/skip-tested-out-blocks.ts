import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { settleLessonSets } from "../../sets/_utils/settle-stop";

/** Caller holds the learner lock. */
export async function skipSettledLessonBlocks(
  tx: TransactionClient,
  { lessonIds, userId }: { lessonIds: readonly string[]; userId: string },
): Promise<void> {
  if (lessonIds.length === 0) {
    return;
  }

  await settleLessonSets(tx, { lessonIds, userId });
}
