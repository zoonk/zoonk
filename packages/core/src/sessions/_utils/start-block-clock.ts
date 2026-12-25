import "server-only";
import { type StudySessionBlock, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { readBlockPayload } from "../block-payload";
import { pauseOtherStudyBlocks, pausedBlockTiming } from "./block-timing";

export async function startBlockClock({
  block,
  lockedIds,
  now,
  tx,
}: {
  block: StudySessionBlock;
  lockedIds: readonly string[];
  now: Date;
  tx: TransactionClient;
}) {
  // Filling a checkpoint may have replaced its payload since the start read.
  const filled = foundRow(await tx.query.studySessionBlocks.findFirst({ where: { id: block.id } }));
  const payload = readBlockPayload(filled);

  await pauseOtherStudyBlocks({ blockId: block.id, lockedIds, now, tx });

  const started = foundRow(
    await tx
      .update(tables.studySessionBlocks)
      .set({
        payload: {
          ...payload,
          timing: {
            ...pausedBlockTiming({ block: filled, now }),
            activeAt: now.toISOString(),
            clock: null,
          },
        },
        startedAt: filled.startedAt ?? now,
        status: "active",
      })
      .where(eq(tables.studySessionBlocks.id, block.id))
      .returning({
        id: tables.studySessionBlocks.id,
        kind: tables.studySessionBlocks.kind,
        lessonId: tables.studySessionBlocks.lessonId,
        startedAt: tables.studySessionBlocks.startedAt,
        status: tables.studySessionBlocks.status,
      }),
  );

  return { block: started, status: "ready" as const };
}
