import "server-only";
import { countAskableQuestions } from "../../sessions/_utils/askable-questions";
import { readBlockPayload } from "../../sessions/block-payload";
import { getCheckpointMinutes } from "../checkpoint-minutes";
import { FIGHT_QUESTIONS } from "../checkpoint-rules";
import { type FightPreview } from "./fight-preview";
import { type ChallengeBlock } from "./owned-challenge";

type ChallengeSize = { minutes: number | null; questions: number | null };

function getCheckpointSize(questions: number): ChallengeSize {
  return { minutes: getCheckpointMinutes(questions), questions };
}

async function loadCheckpointSize(block: ChallengeBlock, userId: string): Promise<ChallengeSize> {
  const { checkpointAnswers, itemIds } = readBlockPayload(block);

  return getCheckpointSize(
    block.status === "active"
      ? await countAskableQuestions({
          answeredItemIds: checkpointAnswers.map((answer) => answer.itemId),
          itemIds,
          userId,
        })
      : itemIds.length,
  );
}

export async function loadChallengeSize({
  block,
  callMinutes,
  preview,
  userId,
}: {
  block: ChallengeBlock | null;
  callMinutes: number | null;
  preview: FightPreview | null;
  userId: string;
}): Promise<ChallengeSize> {
  if (callMinutes !== null) {
    return { minutes: callMinutes, questions: 0 };
  }

  if (block) {
    return loadCheckpointSize(block, userId);
  }

  return getCheckpointSize(preview?.questions ?? FIGHT_QUESTIONS);
}
