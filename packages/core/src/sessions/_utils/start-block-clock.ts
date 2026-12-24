import "server-only";
import { type StudySessionBlock, type TransactionClient, found } from "@zoonk/db";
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
  const filled = await tx.orm.public.StudySessionBlock.where({ id: block.id }).firstOrThrow();
  const payload = readBlockPayload(filled);

  await pauseOtherStudyBlocks({ blockId: block.id, lockedIds, now, tx });

  const started = await found(
    tx.orm.public.StudySessionBlock.where({ id: block.id })
      .select("id", "kind", "lessonId", "startedAt", "status")
      .updateAll({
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
      }),
  );

  return { block: started, status: "ready" as const };
}
