import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { loadState } from "./sitting-state";
import { chargeTalk } from "./talk-charge";

/**
 * Something of ours failed during a test, so its clock stops where it was at `since`, and the
 * minutes its call didn't use go back to them. Only for a failure our own server saw, never for one
 * the app reports.
 */
export async function pauseClock({
  since,
  userId,
  ...sitting
}: { since: Date; userId: string } & ({ conversationId: string } | { id: string })) {
  const running = await db.query.skillTests.findFirst({
    columns: { id: true },
    where: { ...sitting, finishedAt: { isNull: true }, userId },
  });

  if (!running) {
    return;
  }

  const { id } = running;

  const isPaused = await writeLearnerChange<boolean>({ userId }, async (tx) => {
    const state = await loadState(tx, { id, isLate: true, userId });

    if (
      !state ||
      state.stage === "finish" ||
      state.stage === "finished" ||
      ("conversationId" in sitting && state.stage !== "speaking")
    ) {
      return unchanged(false);
    }

    await tx
      .update(tables.skillTests)
      .set({ pausedAt: state.sitting.pausedAt ?? since })
      .where(eq(tables.skillTests.id, id));

    await chargeTalk(tx, state.sitting);
    return true;
  });

  if (isPaused) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }
}
