import "server-only";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { countAskableQuestions } from "../../sessions/_utils/askable-questions";
import { readBlockPayload } from "../../sessions/block-payload";
import { getCheckpointMinutes } from "../checkpoint-minutes";
import {
  CHECKPOINT_QUESTIONS,
  SHORT_TRICKSTER_QUESTIONS,
  getPlannedQuestions,
} from "../checkpoint-rules";
import { getOfferQuestions, readBossOffer } from "./challenge-offer";
import { type ChallengeBlock, type OwnedChallenge } from "./owned-challenge";

type ChallengeSize = { minutes: number | null; questions: number | null };

async function loadCheckpointSize(block: ChallengeBlock): Promise<ChallengeSize> {
  const payload = readBlockPayload(block);
  const itemIds = payload.itemIds;

  if (block.status === "active") {
    return getCheckpointSize(
      await countAskableQuestions({
        answeredItemIds: payload.checkpointAnswers.map((answer) => answer.itemId),
        itemIds,
      }),
    );
  }

  return getCheckpointSize(
    getPlannedQuestions(
      itemIds.length,
      payload.checkpoint?.weeklyActivity === "trickster" ? SHORT_TRICKSTER_QUESTIONS : undefined,
    ),
  );
}

function getCheckpointSize(questions: number | null): ChallengeSize {
  return { minutes: questions === null ? null : getCheckpointMinutes(questions), questions };
}

const CALL_SIZE: ChallengeSize = { minutes: CHECKPOINT_CALL_BLOCK_MINUTES, questions: 0 };

export function loadChallengeSize({
  block,
  call,
  challenge,
}: {
  block: ChallengeBlock | null;
  call: boolean;
  challenge: OwnedChallenge;
}): ChallengeSize | Promise<ChallengeSize> {
  if (call) {
    return CALL_SIZE;
  }

  return block ? loadCheckpointSize(block) : getOfferSize(challenge);
}

/** A fight waits for all its planned questions, so a boss with no saved offer asks the full count. */
function getOfferSize(challenge: OwnedChallenge): ChallengeSize {
  const offer = readBossOffer(challenge);

  if (!offer) {
    return getCheckpointSize(CHECKPOINT_QUESTIONS);
  }

  const questions = getOfferQuestions(offer);

  if (questions === null) {
    return getCheckpointSize(null);
  }

  return { minutes: offer.waiting ? 0 : offer.minutes, questions };
}
