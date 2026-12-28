import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { loadState } from "./sitting-state";
import { chargeTalk } from "./talk-charge";

/**
 * Something of ours failed during a test, so its clock stops for good: what they did stays, nothing
 * ends it but its last part, and the minutes its call didn't use go back to them.
 */
export async function stopClock({
  userId,
  ...sitting
}: { userId: string } & ({ conversationId: string } | { id: string })) {
  const running = await db.query.skillTests.findFirst({
    columns: { id: true },
    where: { ...sitting, finishedAt: { isNull: true }, userId },
  });

  if (!running) {
    return;
  }

  const { id } = running;

  const isStopped = await writeLearnerChange<boolean>({ userId }, async (tx) => {
    const state = await loadState(tx, { id, isLate: true, userId });

    if (
      !state ||
      state.stage === "finish" ||
      state.stage === "finished" ||
      ("conversationId" in sitting && state.stage !== "speaking")
    ) {
      return unchanged(false);
    }

    await tx.update(tables.skillTests).set({ dueAt: null }).where(eq(tables.skillTests.id, id));
    await chargeTalk(tx, state.sitting);
    return true;
  });

  if (isStopped) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }
}
