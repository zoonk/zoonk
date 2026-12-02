import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type CheckpointOutcome } from "../../checkpoints/_utils/checkpoint-outcome";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { readBlockPayload } from "../block-payload";
import {
  type BlockOutcome,
  capExtraPractice,
  getAnswersEnergyDelta,
  getOutcomeBonus,
} from "../brain-power";
import { getBlockMinutes } from "../daily-goal";
import { type MissionCompletionSource } from "../missions/settle-missions";
import { oweDaySettlement } from "../settle-owed-session-day";
import { getBlockElapsedMs, pausedBlockTiming } from "./block-timing";
import { getNetScore, getNetScoredItemIds } from "./net-score";
import { completePlanItem, isPlanItemFinished, moveLostCheckpoint } from "./plan-items";
import {
  type PreparedBlock,
  type SettleInput,
  prepareQuestionBlock,
} from "./prepare-question-block";
import { getQuestionStoryOpening } from "./question-story-opening";
import { recordQuestionBlockEvents } from "./record-question-block-events";
import { lockSessionAnswerBlock } from "./record-session-attempt";
import { type SessionAnswer } from "./session-answers";
import { trackQuestionBlockCompleted } from "./session-events";
import { type ProgressChange, applySessionProgress } from "./session-progress";
import { getMasteryRewards, readSessionSnapshot, withPaidRewards } from "./session-snapshot";
import { type StudySessionRow } from "./study-session-access";

const SECONDS_PER_MINUTE = 60;

export type QuestionBlockSettlement = {
  answers: SessionAnswer[];
  brainPower: number;
  brainPowerBefore: number;
  capsulesOpened: number;
  checkpoint: CheckpointOutcome | null;
  correct: number;
  energy: ProgressChange;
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

async function loadExtraEarnedToday(
  tx: TransactionClient,
  { localDate, userId }: { localDate: Date; userId: string },
) {
  const blocks = await tx.studySessionBlock.findMany({
    select: { brainPower: true, id: true, payload: true },
    where: { session: { localDate, userId }, status: "completed" },
  });

  return blocks
    .filter((block) => readBlockPayload(block).extra)
    .reduce((sum, block) => sum + block.brainPower, 0);
}

export function countOpenedCapsules({
  own,
  payload,
}: Pick<PreparedBlock, "own" | "payload">): number {
  return payload.capsules.filter((capsule) =>
    own.some((answer) => answer.itemId && capsule.itemIds.includes(answer.itemId)),
  ).length;
}

/** Read mastery rewards under the session lock so concurrent block completions cannot pay a skill twice. */
async function getBlockBrainPower(
  tx: TransactionClient,
  {
    prepared,
    session,
    userId,
  }: { prepared: PreparedBlock; session: StudySessionRow; userId: string },
) {
  const { payload, checkpoint } = prepared;

  const row = await tx.studySession.findUniqueOrThrow({
    select: { startSnapshot: true },
    where: { id: session.id },
  });

  const snapshot = readSessionSnapshot(row.startSnapshot);

  const masteryRewards = snapshot
    ? getMasteryRewards({ current: prepared.current, snapshot })
    : { mastered: [], solid: [] };

  const outcome: BlockOutcome = {
    capsulesOpened: countOpenedCapsules(prepared),
    checkpoint: checkpoint ? { kind: checkpoint.kind, passed: checkpoint.passed } : null,
    firstLessonCompletion: false,
    skillsMastered: masteryRewards.mastered.length,
    skillsSolid: masteryRewards.solid.length,
  };

  const earned = prepared.scored.brainPower + getOutcomeBonus(outcome);

  const brainPower = payload.extra
    ? capExtraPractice({
        earned,
        earnedToday: await loadExtraEarnedToday(tx, { localDate: session.localDate, userId }),
      })
    : earned;

  if (snapshot) {
    await tx.studySession.update({
      data: { startSnapshot: withPaidRewards({ rewards: masteryRewards, snapshot }) },
      where: { id: session.id },
    });
  }

  return { brainPower, capsulesOpened: outcome.capsulesOpened };
}

type QuestionSettlementInput = SettleInput & {
  settledBySkip?: true;
  source?: MissionCompletionSource;
};

export async function settleLockedQuestionBlock(
  tx: TransactionClient,
  input: QuestionSettlementInput,
): Promise<SettleQuestionBlockResult> {
  const { block, session, settledBySkip, source, timeZone, userId } = input;

  if (block.status !== "active" && block.status !== "pending") {
    return { status: "blockFinished" };
  }

  const prepared = await prepareQuestionBlock({ ...input, db: tx });

  if (typeof prepared === "string") {
    return { status: prepared };
  }

  const { checkpoint, correct, own, payload, scored } = prepared;
  const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });

  const { count } = await tx.studySessionBlock.updateMany({
    data: { completedAt: lock.completedAt, status: "completed" },
    where: { id: block.id, status: { in: ["active", "pending"] } },
  });

  if (count === 0) {
    return { status: "blockFinished" };
  }

  await oweDaySettlement(tx, { block, source, timeZone, userId });

  const reward = await getBlockBrainPower(tx, { prepared, session, userId });

  const seconds = Math.round(
    getBlockMinutes({
      completedAt: lock.completedAt,
      estimatedMinutes: block.estimatedMinutes ?? 0,
      startedAt: payload.timing
        ? new Date(lock.completedAt.getTime() - getBlockElapsedMs({ block, now: lock.completedAt }))
        : block.startedAt,
    }) * SECONDS_PER_MINUTE,
  );

  const progress = await applySessionProgress(tx, {
    completion: true,
    delta: {
      brainPower: reward.brainPower,
      correctAnswers: correct,
      energyDelta: getAnswersEnergyDelta({ correct, incorrect: own.length - correct }),
      incorrectAnswers: own.length - correct,
      seconds,
    },
    lock,
    userId,
  });

  const glasses = await recordQuestionBlockEvents(tx, {
    block,
    brainPower: reward.brainPower,
    completedAt: lock.completedAt,
    own,
    payload,
    points: scored.points,
    seconds,
    session,
    timeZone,
    userId,
  });

  // A lost phase checkpoint retries tomorrow; a finished weekly challenge does not.
  const done = checkpoint ? checkpoint.passed || checkpoint.kind === "weekly" : true;

  let certificateCodes: string[] = [];

  if (payload.planItemId) {
    const item = { planItemId: payload.planItemId, userId };

    if (!done) {
      await moveLostCheckpoint(tx, { ...item, localDate: session.localDate });
    } else if (await isPlanItemFinished(tx, { block, ...item })) {
      certificateCodes = await completePlanItem(tx, { ...item, now: lock.completedAt });
    }
  }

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

  const opening = getQuestionStoryOpening({
    block,
    brainPower: reward.brainPower,
    checkpoint,
    correct,
    netScore,
    seconds,
    total: own.length,
  });

  await tx.studySessionBlock.update({
    data: {
      brainPower: reward.brainPower,
      payload: {
        ...payload,
        milestoneReward: {
          bossWon: checkpoint !== null && checkpoint.kind !== "weekly" && checkpoint.passed,
          brainPower: progress.brainPower,
        },
        settledBySkip,
        storyFacts: {
          brainPower: progress.brainPower,
          certificateCodes,
          energy: progress.energy,
          glasses,
          opening,
        },
        timing: pausedBlockTiming({ block, now: lock.completedAt }),
      },
    },
    where: { id: block.id },
  });

  return {
    settlement: {
      answers: own,
      brainPower: reward.brainPower,
      brainPowerBefore: progress.brainPower.before,
      capsulesOpened: reward.capsulesOpened,
      checkpoint,
      correct,
      energy: progress.energy,
      seconds,
      topHyperdrive: scored.topLevel,
      total: own.length,
    },
    status: "ready",
  };
}

export async function settleQuestionBlock(
  input: QuestionSettlementInput,
): Promise<SettleQuestionBlockResult> {
  const { block, session, userId } = input;

  const result = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    await lockSessionAnswerBlock({ blockId: block.id, sessionId: session.id, tx, userId });

    const blocks = await tx.studySessionBlock.findMany({
      orderBy: { position: "asc" },
      where: { sessionId: session.id },
    });

    const current = blocks.find((candidate) => candidate.id === block.id);

    if (!current) {
      return unchanged({ status: "blockFinished" });
    }

    const settled = await settleLockedQuestionBlock(tx, {
      ...input,
      block: current,
      session: { ...session, blocks },
    });

    return settled.status === "ready" ? settled : unchanged(settled);
  });

  if (result.status === "ready") {
    trackQuestionBlockCompleted({
      block,
      payload: readBlockPayload(block),
      session,
      settlement: result.settlement,
    });
  }

  return result;
}
