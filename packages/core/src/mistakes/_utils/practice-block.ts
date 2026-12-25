import "server-only";
import { type Mistake, type TransactionClient, db, eq, foundRow, jsonAt, tables } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readBlockPayload } from "../../sessions/block-payload";
import { loadMistakeReplays } from "../mistake-replay";
import { openVisibleMistakeWhere } from "./visible-mistake";

export async function findPracticeBlock({
  blockId,
  learner: { organizationId, userId },
}: {
  blockId: string;
  learner: LearnerScope;
}) {
  if (!isUuid(blockId)) {
    return null;
  }

  const block = await db.query.studySessionBlocks.findFirst({
    where: {
      id: blockId,
      session: { ...(organizationId && { goal: { organizationId } }), userId },
    },
    with: { session: { with: { goal: true } } },
  });

  if (!block) {
    return null;
  }

  const { mistakeIds } = readBlockPayload(block);
  return mistakeIds.length > 0 ? { block, mistakeIds, session: block.session } : null;
}

/**
 * An answer that couldn't be checked saves no attempt, and a mistake the app can't show is left out
 * of the run, so the block records that its run served the mistake; it never fixes the mistake or
 * counts as an answer.
 */
export async function markUncheckedBlockMistakes({
  blockId,
  mistakeIds,
  userId,
}: {
  blockId: string;
  mistakeIds: string[];
  userId: string;
}): Promise<void> {
  if (mistakeIds.length === 0) {
    return;
  }

  await writeLearnerChange({ userId }, async (tx) => {
    const changed = await addUncheckedBlockMistakes(tx, { blockId, mistakeIds, userId });
    return changed ? null : unchanged(null);
  });
}

/** Inside the caller's learner write; false when the block has nothing new to record. */
export async function addUncheckedBlockMistakes(
  tx: TransactionClient,
  { blockId, mistakeIds, userId }: { blockId: string; mistakeIds: string[]; userId: string },
): Promise<boolean> {
  const block = await tx.query.studySessionBlocks.findFirst({
    where: { id: blockId, session: { userId }, status: "active" },
  });

  const payload = block ? readBlockPayload(block) : null;

  const added = [...new Set(mistakeIds)].filter(
    (id) => payload?.mistakeIds.includes(id) && !payload.uncheckedMistakeIds.includes(id),
  );

  if (!block || !payload || added.length === 0) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.studySessionBlocks)
      .set({
        payload: { ...payload, uncheckedMistakeIds: [...payload.uncheckedMistakeIds, ...added] },
      })
      .where(eq(tables.studySessionBlocks.id, block.id))
      .returning({ id: tables.studySessionBlocks.id }),
  );

  return true;
}

/** The block's mistakes its run hasn't asked yet, on whatever day the run asked the others. */
export async function loadPendingBlockMistakes({
  blockId,
  mistakeIds,
  userId,
}: {
  blockId: string;
  mistakeIds: string[];
  userId: string;
}): Promise<{ mistakes: Mistake[]; replays: Awaited<ReturnType<typeof loadMistakeReplays>> }> {
  if (mistakeIds.length === 0) {
    return { mistakes: [], replays: new Map() };
  }

  const [open, attempts] = await Promise.all([
    db.query.mistakes.findMany({
      where: { ...openVisibleMistakeWhere, id: { in: [...mistakeIds] }, userId },
    }),
    db.query.attempts.findMany({
      columns: { answer: true },
      where: {
        RAW: (row) => jsonAt(row.answer, ["practiceBlockId"]).eq(blockId),
        studySessionId: { isNull: true },
        userId,
      },
    }),
  ]);

  const answered = new Set(
    attempts.map((attempt) => getString(attempt.answer, "practiceMistakeId")),
  );

  const byId = new Map(open.map((mistake) => [mistake.id, mistake]));

  const ordered = mistakeIds
    .map((id) => (answered.has(id) ? undefined : byId.get(id)))
    .filter((mistake): mistake is Mistake => mistake !== undefined);

  return { mistakes: ordered, replays: await loadMistakeReplays({ mistakes: ordered, userId }) };
}
