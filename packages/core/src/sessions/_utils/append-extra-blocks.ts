import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { isMapReview, readBlockPayload } from "../block-payload";
import { lockStudyBlockClocks, pauseOtherStudyBlocks } from "./block-timing";
import { type ExtraBlocks } from "./extra-blocks";
import { type StudyBlockView, toStudyBlockView } from "./session-view";
import { type StudySessionRow } from "./study-session-access";

/** Requires the session append lock to keep concurrent appends from reusing positions. */
export async function appendExtraBlocks({
  planned,
  session,
  transaction,
}: {
  planned: ExtraBlocks;
  session: StudySessionRow;
  transaction: TransactionClient;
}): Promise<StudyBlockView> {
  const start = Math.max(-1, ...session.blocks.map((block) => block.position)) + 1;

  const now = new Date();

  const blocks: StudySessionBlock[] = await transaction.studySessionBlock.createManyAndReturn({
    data: planned.map((block, index) => ({
      ...block,
      position: start + index,
      sessionId: session.id,
      ...(isMapReview(block.payload) && {
        payload: { ...block.payload, timing: { activeAt: now.toISOString(), elapsedMs: 0 } },
        startedAt: now,
        status: "active",
      }),
    })),
  });

  await transaction.studySession.update({ data: { status: "active" }, where: { id: session.id } });

  const first = blocks.find((block) => block.position === start);

  if (!first) {
    throw new Error("The first bonus block wasn't saved.");
  }

  if (isMapReview(readBlockPayload(first))) {
    const lockedIds = await lockStudyBlockClocks({
      blockId: first.id,
      tx: transaction,
      userId: session.userId,
    });

    await pauseOtherStudyBlocks({ blockId: first.id, lockedIds, now, tx: transaction });
  }

  return toStudyBlockView({
    answeredItemIds: new Set(),
    block: first,
    blocks: [...session.blocks, ...blocks],
    goalKind: session.goal?.kind ?? null,
  });
}
