import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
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
  const filled = await tx.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } });
  const payload = readBlockPayload(filled);

  await pauseOtherStudyBlocks({ blockId: block.id, lockedIds, now, tx });

  const started = await tx.studySessionBlock.update({
    data: {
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
    },
    select: { id: true, kind: true, lessonId: true, startedAt: true, status: true },
    where: { id: block.id },
  });

  return { block: started, status: "ready" as const };
}
