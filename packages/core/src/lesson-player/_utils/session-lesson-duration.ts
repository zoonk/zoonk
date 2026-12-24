import "server-only";
import {
  type LearningEvent,
  type StudySessionBlock,
  type TransactionClient,
  found,
} from "@zoonk/db";
import {
  getCappedLessonDurationSeconds,
  pauseTiming,
} from "../../player/contracts/completion-duration";
import { pausedBlockTiming } from "../../sessions/_utils/block-timing";
import { readBlockPayload } from "../../sessions/block-payload";
import { readRunTiming } from "./lesson-clock";

/** Pass the run's block locked in the same transaction; session lessons share the block's focused clock. */
export async function getLessonCompletionSeconds({
  answers,
  block,
  now,
  run,
  tx,
}: {
  answers: readonly { answeredAt: Date }[];
  block: StudySessionBlock | null;
  now: Date;
  run: LearningEvent;
  tx: TransactionClient;
}): Promise<number> {
  /** An earlier sitting must not charge study time its block already paid. */
  if (
    block?.completedAt &&
    run.startedAt <= block.completedAt &&
    readBlockPayload(block).timing?.recordedMs !== undefined
  ) {
    return 0;
  }

  const payload = block?.status === "active" ? readBlockPayload(block) : null;

  const standalone = readRunTiming(run);

  const timing =
    block && payload?.timing && !standalone.clock
      ? pausedBlockTiming({ block, now })
      : pauseTiming({ lesson: true, now, timing: standalone });

  const seconds = getCappedLessonDurationSeconds({ answers, timing });

  if (!block || !payload) {
    return seconds;
  }

  await found(
    tx.orm.public.StudySessionBlock.where({ id: block.id }).updateAll({
      payload: { ...payload, timing: { ...timing, recordedMs: timing.elapsedMs } },
    }),
  );

  return seconds;
}
