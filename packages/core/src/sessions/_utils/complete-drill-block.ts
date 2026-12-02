import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { readBlockPayload } from "../block-payload";
import { oweDaySettlement } from "../settle-owed-session-day";
import { doneBeat } from "../story-facts";
import { pausedBlockTiming, readFocusedBlockSeconds } from "./block-timing";

export async function completeDrillBlock(
  tx: TransactionClient,
  {
    block,
    now,
    settledBySkip,
    startedAt,
    timeZone,
    userId,
  }: {
    block: StudySessionBlock;
    now: Date;
    settledBySkip?: true;
    startedAt?: Date;
    timeZone: string;
    userId: string;
  },
): Promise<boolean> {
  const { count } = await tx.studySessionBlock.updateMany({
    data: {
      completedAt: now,
      payload: {
        ...readBlockPayload(block),
        settledBySkip,
        storyFacts: {
          brainPower: { after: 0, before: 0 },
          energy: { after: 0, before: 0 },
          opening: doneBeat({
            brainPower: 0,
            completionId: block.id,
            correct: 0,
            seconds: readFocusedBlockSeconds(block, now),
            taskKind: block.kind,
            total: 0,
          }),
        },
        timing: pausedBlockTiming({ block, now }),
      },
      startedAt,
      status: "completed",
    },
    where: { id: block.id, status: { in: ["active", "pending"] } },
  });

  if (count > 0) {
    await oweDaySettlement(tx, { block, timeZone, userId });
  }

  return count > 0;
}
