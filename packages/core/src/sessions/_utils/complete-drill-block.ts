import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { readBlockPayload } from "../block-payload";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { type StoryFacts } from "../story-facts";
import { pausedBlockTiming } from "./block-timing";

export async function completeDrillBlock(
  tx: TransactionClient,
  {
    block,
    now,
    settledBySkip,
    startedAt,
    storyFacts,
    timeZone,
    userId,
  }: {
    block: StudySessionBlock;
    now: Date;
    settledBySkip?: true;
    startedAt?: Date;
    storyFacts: StoryFacts;
    timeZone: string;
    userId: string;
  },
) {
  const payload = {
    ...readBlockPayload(block),
    settledBySkip,
    storyFacts,
    timing: pausedBlockTiming({ block, now }),
  };

  const { count } = await tx.studySessionBlock.updateMany({
    data: { completedAt: now, payload, startedAt, status: "completed" },
    where: { id: block.id, status: { in: ["active", "pending"] } },
  });

  if (count > 0) {
    await oweBlockCompletion(tx, { block, timeZone, userId });
  }

  return count > 0 ? payload : null;
}
