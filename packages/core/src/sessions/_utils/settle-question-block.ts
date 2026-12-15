import "server-only";
import { type Milestone, type TransactionClient } from "@zoonk/db";
import { type CheckpointOutcome } from "../../checkpoints/_utils/checkpoint-outcome";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { trackAwardedMilestones } from "../../milestones/award-milestones";
import { loadFinishFacts } from "../../sets/_utils/finish-facts";
import { getAnswerTimeMs } from "../../stats/_utils/settle-answered-activity";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { type ProgressChange } from "../../stats/credit-activity";
import { type BlockPayload, readBlockPayload } from "../block-payload";
import { type BlockOutcome, getOutcomeBonus, isTricksterDuel } from "../brain-power";
import { type MissionCompletionSource } from "../missions/settle-missions";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { getCreditedBlockSeconds, pausedBlockTiming } from "./block-timing";
import { creditQuestionBlock } from "./credit-question-block";
import { getNetScore, getNetScoredItemIds } from "./net-score";
import { completePlanItem } from "./plan-items";
import {
  type PreparedBlock,
  type SettleInput,
  prepareQuestionBlock,
} from "./prepare-question-block";
import { settleQuestionStoryOpening } from "./question-story-opening";
import { lockSessionAnswerBlock } from "./record-session-attempt";
import { type SessionAnswer, countOpenedCapsules } from "./session-answers";
import { trackQuestionBlockCompleted } from "./session-events";

export type QuestionBlockSettlement = {
  answers: SessionAnswer[];
  badge?: Milestone;
  brainPower: number;
  brainPowerBefore: number;
  capsulesOpened: number;
  checkpoint: CheckpointOutcome | null;
  correct: number;
  energy: ProgressChange;
  payload: BlockPayload;
  seconds: number;
  topHyperdrive: number;
  total: number;
};

export type SettleQuestionBlockResult =
  | { settlement: QuestionBlockSettlement; status: "ready" }
  | { status: "blockFinished" }
  | { status: "emptyBlock" }
  | { status: "noAnswers" }
  | { status: "unanswered" };

function getBlockBrainPower(prepared: PreparedBlock, checkpoint: CheckpointOutcome | null) {
  const capsulesOpened = countOpenedCapsules(prepared);

  const outcome: BlockOutcome = {
    capsulesOpened,
    checkpoint,
    firstLessonCompletion: false,
    skillsMastered: 0,
    skillsSolid: 0,
  };

  return { brainPower: prepared.scored.brainPower + getOutcomeBonus(outcome), capsulesOpened };
}

type QuestionSettlementInput = SettleInput & {
  /** A mock settled after its hand-in credits the hand-in's instant. */
  finishedAt?: Date;
  settledBySkip?: true;
  source?: MissionCompletionSource;
};

async function settleQuestionPlanItem(
  tx: TransactionClient,
  {
    checkpoint,
    now,
    planItemId,
    userId,
  }: Pick<SettleInput, "userId"> & {
    checkpoint: CheckpointOutcome | null;
    now: Date;
    planItemId: string | null;
  },
) {
  if (!planItemId) {
    return null;
  }

  const item = { planItemId, userId };

  if (checkpoint && isTricksterDuel(checkpoint) && !checkpoint.passed) {
    return null;
  }

  return completePlanItem(tx, { ...item, now });
}

async function settleLockedQuestionBlock(
  tx: TransactionClient,
  input: QuestionSettlementInput,
): Promise<SettleQuestionBlockResult> {
  const { block, finishedAt, session, settledBySkip, source, timeZone, userId } = input;

  if (block.status !== "active") {
    return { status: "blockFinished" };
  }

  const prepared = await prepareQuestionBlock({ ...input, db: tx });

  if (typeof prepared === "string") {
    return { status: prepared };
  }

  const { checkpoint, correct, own, payload, scored } = prepared;
  const lock = await getCompletionEnergyContext({ finishedAt, timeZone, transaction: tx, userId });

  const { count } = await tx.studySessionBlock.updateMany({
    data: { completedAt: lock.completedAt, status: "completed" },
    where: { id: block.id, status: "active" },
  });

  if (count === 0) {
    return { status: "blockFinished" };
  }

  const planItem = await settleQuestionPlanItem(tx, {
    checkpoint,
    now: lock.completedAt,
    planItemId: payload.planItemId,
    userId,
  });

  await oweBlockCompletion(tx, { block, source, timeZone, userId });

  const won = checkpoint !== null && isTricksterDuel(checkpoint) && checkpoint.passed;
  const unrewardedWin = won && payload.planItemId !== null && !planItem?.completed;
  const rewardedCheckpoint = unrewardedWin ? null : checkpoint;

  const reward = getBlockBrainPower(prepared, rewardedCheckpoint);

  const timing = pausedBlockTiming({ block, now: lock.completedAt });

  const seconds = getCreditedBlockSeconds({
    elapsedMs: timing.elapsedMs,
    estimatedMinutes: block.estimatedMinutes,
    measuredMs:
      block.kind === "produce"
        ? own.reduce((sum, answer) => sum + answer.durationMs, 0)
        : getAnswerTimeMs(own),
  });

  const { credit, glasses } = await creditQuestionBlock(tx, {
    block,
    brainPower: reward.brainPower,
    lock,
    own,
    payload,
    points: scored.points,
    seconds,
    session,
    timeZone,
    userId,
  });

  const { progress } = credit;

  // Saved before the finished set is read, whose total sums its blocks' rewards.
  await tx.studySessionBlock.update({
    data: { brainPower: credit.brainPower },
    where: { id: block.id },
  });

  const finishFacts = await loadFinishFacts(tx, {
    blockId: block.id,
    since: lock.completedAt,
    userId,
  });

  const netItemIds = new Set(getNetScoredItemIds([block]));

  const netScore =
    netItemIds.size > 0
      ? await getNetScore({
          db: tx,
          itemIds: own.flatMap(({ itemId }) => (itemId && netItemIds.has(itemId) ? [itemId] : [])),
          sessionId: session.id,
          userId,
        })
      : null;

  const { badge, opening } = await settleQuestionStoryOpening(tx, {
    block,
    brainPower: credit.brainPower,
    checkpoint: rewardedCheckpoint,
    completedAt: lock.completedAt,
    correct,
    netScore,
    total: own.length,
    userId,
  });

  const completedPayload = {
    ...payload,
    milestoneReward: { bossWon: won && !unrewardedWin, brainPower: progress.brainPower },
    settledBySkip,
    storyFacts: {
      brainPower: progress.brainPower,
      certificateCodes: planItem?.certificateCodes ?? [],
      energy: progress.energy,
      ...finishFacts,
      glasses,
      opening,
    },
    timing,
  };

  await tx.studySessionBlock.update({
    data: { payload: completedPayload },
    where: { id: block.id },
  });

  return {
    settlement: {
      answers: own,
      badge,
      brainPower: credit.brainPower,
      brainPowerBefore: progress.brainPower.before,
      capsulesOpened: reward.capsulesOpened,
      checkpoint,
      correct,
      energy: progress.energy,
      payload: completedPayload,
      seconds,
      topHyperdrive: scored.topLevel,
      total: own.length,
    },
    status: "ready",
  };
}

/** Settles the block inside a learner write that already holds the plans and the learner. */
export async function settleQuestionBlockIn(
  tx: TransactionClient,
  input: QuestionSettlementInput,
): Promise<SettleQuestionBlockResult> {
  const { block, session, userId } = input;

  await lockSessionAnswerBlock({ blockId: block.id, sessionId: session.id, tx, userId });

  const blocks = await tx.studySessionBlock.findMany({
    orderBy: { position: "asc" },
    where: { sessionId: session.id },
  });

  const current = blocks.find((candidate) => candidate.id === block.id);

  if (!current) {
    return { status: "blockFinished" };
  }

  return settleLockedQuestionBlock(tx, {
    ...input,
    block: current,
    session: { ...session, blocks },
  });
}

export async function settleQuestionBlock(
  input: QuestionSettlementInput,
): Promise<SettleQuestionBlockResult> {
  const { block, session, userId } = input;

  const result = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const settled = await settleQuestionBlockIn(tx, input);
    return settled.status === "ready" ? settled : unchanged(settled);
  });

  if (result.status === "ready") {
    if (result.settlement.badge) {
      trackAwardedMilestones(userId, [result.settlement.badge]);
    }

    trackQuestionBlockCompleted({
      block,
      payload: readBlockPayload(block),
      session,
      settlement: result.settlement,
    });
  }

  return result;
}
