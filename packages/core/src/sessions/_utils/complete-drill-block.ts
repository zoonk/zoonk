import "server-only";
import { type StudySessionBlock, type TransactionClient, matching, tables } from "@zoonk/db";
import { readBlockPayload } from "../block-payload";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { type StoryFacts } from "../story-facts";
import { pausedBlockTiming } from "./block-timing";

/** `brainPower` is what the drill's run credited, kept on the block. */
export async function completeDrillBlock(
  tx: TransactionClient,
  {
    block,
    brainPower,
    now,
    settledBySkip,
    startedAt,
    storyFacts,
    timeZone,
    userId,
  }: {
    block: StudySessionBlock;
    brainPower: number;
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

  const count =
    (
      await tx
        .update(tables.studySessionBlocks)
        .set({ brainPower, completedAt: now, payload, startedAt, status: "completed" })
        .where(matching.studySessionBlocks({ id: block.id, status: "active" }))
    ).rowCount ?? 0;

  if (count > 0) {
    await oweBlockCompletion(tx, { block, timeZone, userId });
  }

  return count > 0 ? payload : null;
}
