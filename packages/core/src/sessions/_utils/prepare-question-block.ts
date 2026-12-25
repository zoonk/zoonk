import "server-only";
import { type StudySessionBlock, type TransactionClient, db } from "@zoonk/db";
import {
  type CheckpointOutcome,
  getCheckpointOutcome,
  isBlockDuelDecided,
} from "../../checkpoints/_utils/checkpoint-outcome";
import {
  type BlockPayload,
  getBlockItemIds,
  getSavedQuestionIds,
  readBlockPayload,
} from "../block-payload";
import { scoreAnswers } from "../brain-power";
import { countAskableQuestions } from "./askable-questions";
import { loadBlockSkillStates } from "./load-block-skill-states";
import { type SessionAnswer, getBlockAnswers, loadSessionAnswers } from "./session-answers";
import { type StudySessionRow } from "./study-session-access";

export type PreparedBlock = {
  checkpoint: CheckpointOutcome | null;
  correct: number;
  current: Awaited<ReturnType<typeof loadBlockSkillStates>>;
  own: SessionAnswer[];
  payload: BlockPayload;
  scored: ReturnType<typeof scoreAnswers>;
};

export type SettleInput = {
  block: StudySessionBlock;
  session: StudySessionRow;
  timeZone: string;
  userId: string;
};

export async function prepareQuestionBlock({
  block,
  db: client = db,
  session,
  userId,
}: SettleInput & { db?: TransactionClient }): Promise<
  PreparedBlock | "emptyBlock" | "noAnswers" | "unanswered"
> {
  const payload = readBlockPayload(block);

  const answers = await loadSessionAnswers({
    blocks: session.blocks,
    db: client,
    sessionId: session.id,
    userId,
  });

  const own = getBlockAnswers({ answers, block });
  const firstAnsweredAt = own[0]?.answeredAt;

  if (!firstAnsweredAt) {
    const itemIds = getBlockItemIds(payload);

    // An essay is never a session question, so a produce block would always count as empty.
    if (
      block.status === "active" &&
      block.kind !== "produce" &&
      getSavedQuestionIds(payload).length === 0 &&
      itemIds.length > 0 &&
      (await countAskableQuestions({ db: client, itemIds, userId })) === 0
    ) {
      return "emptyBlock";
    }

    return "noAnswers";
  }

  const answeredIds = new Set(own.flatMap((answer) => (answer.itemId ? [answer.itemId] : [])));
  const answered = answeredIds.size;
  const itemIds = getBlockItemIds(payload);

  // Judge checkpoints against questions still askable, rather than deleted or unavailable questions.
  const questions =
    payload.checkpoint && answered < itemIds.length
      ? await countAskableQuestions({ answeredItemIds: answeredIds, db: client, itemIds, userId })
      : itemIds.length;

  if (
    payload.checkpoint &&
    answered < questions &&
    !isBlockDuelDecided({ answers: own, payload, questions })
  ) {
    return "unanswered";
  }

  const earlier = answers.filter(
    (answer) => !own.includes(answer) && answer.answeredAt < firstAnsweredAt,
  );

  const current = await loadBlockSkillStates({ answers: own, db: client, userId });

  return {
    checkpoint: getCheckpointOutcome({ answers: own, payload, questions }),
    correct: own.filter((answer) => answer.isCorrect).length,
    current,
    own,
    payload,
    scored: scoreAnswers({ answers: own, streak: scoreAnswers({ answers: earlier }).streak }),
  };
}
