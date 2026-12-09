import "server-only";
import { type Goal, type LearningEvent, type PlanItem, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { loadMilestoneCounts } from "../milestones/award-milestones";
import { hasSavedPath } from "../plans/path/compute-path";
import { parsePlanPhases } from "../plans/planner/plan-state";
import { getFightWeek } from "../plans/planner/weekly-trickster-plan";
import { findOwnedStudyBlock } from "../sessions/_utils/study-session-access";
import { type BlockPayload, readBlockPayload } from "../sessions/block-payload";
import { isTricksterDuel } from "../sessions/brain-power";
import { type StudyBlockResult, loadStudyBlock } from "../sessions/get-study-block";
import { getSession } from "../users/get-session";
import { getAskablePassMark } from "./_utils/checkpoint-outcome";
import { loadCheckpointReinforcement } from "./_utils/checkpoint-reinforcement";
import { isWeeklyRematchOffered } from "./_utils/weekly-rematch";
import { type CheckpointPhase, type CheckpointView } from "./checkpoint-contract";
import { getCheckpointReward } from "./checkpoint-reward";
import { getPassMark, hasPassedCheckpoint } from "./checkpoint-rules";
import { EXAM_DAY_CHECKLIST } from "./weekly-challenge-rules";

type BlockDetail = Extract<StudyBlockResult, { status: "ready" }>["detail"];

export type CheckpointResult =
  | { checkpoint: CheckpointView; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

async function findCheckpointBlock({ blockId, userId }: { blockId: string; userId: string }) {
  return prisma.studySessionBlock.findFirst({
    where: { id: blockId, kind: "checkpoint", session: { userId } },
  });
}

function getRetry({
  goal,
  item,
  onPath,
  playedOn,
  result,
  weekly,
}: {
  goal: Goal | null;
  item: Pick<PlanItem, "status"> | null;
  /** A path has no days, so a fight that wasn't won is open again right away. */
  onPath: boolean;
  playedOn: Date;
  result: CheckpointView["result"];
  weekly: boolean;
}): CheckpointView["retry"] {
  if (!result || result.passed || !item) {
    return null;
  }

  if (item.status !== "todo") {
    return item.status === "done" ? "passed" : null;
  }

  if (onPath) {
    return "open";
  }

  const today = getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) });

  if (weekly) {
    return getFightWeek({ scheduledFor: today }) === getFightWeek({ scheduledFor: playedOn })
      ? "open"
      : null;
  }

  return playedOn.getTime() === today.getTime() ? "tomorrow" : "open";
}

async function loadPlanFacts(
  goalId: string | null,
): Promise<{ onPath: boolean; phases: CheckpointPhase[] }> {
  if (!goalId) {
    return { onPath: false, phases: [] };
  }

  const plan = await prisma.plan.findUnique({
    select: { inputsKey: true, phases: true },
    where: { goalId },
  });

  return {
    onPath: hasSavedPath(plan?.inputsKey ?? null),
    phases: parsePlanPhases(plan?.phases).map((phase, index) => ({ index, name: phase.name })),
  };
}

function getResult({
  detail,
  payload,
  savedScore,
}: {
  detail: BlockDetail;
  payload: BlockPayload;
  savedScore: Pick<LearningEvent, "correctAnswers" | "incorrectAnswers"> | null;
}): CheckpointView["result"] {
  if (detail.block.status !== "completed") {
    return null;
  }

  const answered = detail.questions.filter((question) => question.answered !== null);

  const correct =
    savedScore?.correctAnswers ??
    answered.filter((question) => question.answered?.isCorrect).length;

  const total = savedScore
    ? savedScore.correctAnswers + savedScore.incorrectAnswers
    : answered.length;

  const settled =
    payload.checkpoint && isTricksterDuel(payload.checkpoint) ? payload.milestoneReward : null;

  return {
    correct,
    passed:
      (settled && payload.storyFacts?.opening.kind === "done") ||
      (settled?.bossWon ?? hasPassedCheckpoint({ correct, passMark: getPassMark(total) })),
    total,
  };
}

function getWonReward(
  reward: CheckpointView["reward"],
  { brainPower, payload }: { brainPower: number; payload: BlockPayload },
): CheckpointView["reward"] {
  return payload.storyFacts?.opening.kind === "done"
    ? { badge: false, brainPower, glasses: null, phaseComplete: false }
    : { ...reward, brainPower };
}

/** Requires ownership of the block; returns questions without their answers. */
export async function getCheckpoint(blockId: string): Promise<CheckpointResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const checkpointBlock = isUuid(blockId) ? await findCheckpointBlock({ blockId, userId }) : null;

  if (!checkpointBlock) {
    return { status: "notFound" };
  }

  const owned = await findOwnedStudyBlock({ blockId, sessionId: checkpointBlock.sessionId });

  if (owned.status !== "ready") {
    return { status: "notFound" };
  }

  const { block, session: studySession } = owned;
  const payload = readBlockPayload(block);
  const { planItemId } = payload;
  const checkpoint = payload.checkpoint;

  if (!checkpoint) {
    return { status: "notFound" };
  }

  const [detail, { onPath, phases }, counts, item, reinforcement, savedScore] = await Promise.all([
    loadStudyBlock(owned),
    loadPlanFacts(studySession.goalId),
    loadMilestoneCounts(userId),
    planItemId && isUuid(planItemId)
      ? prisma.planItem.findUnique({ where: { id: planItemId } })
      : null,
    loadCheckpointReinforcement({ block, userId }),
    block.status === "completed"
      ? prisma.learningEvent.findFirst({
          where: {
            contentIds: { equals: blockId, path: ["studySessionBlockId"] },
            endedAt: { not: null },
            kind: { in: ["checkpoint", "mock"] },
            userId,
          },
        })
      : null,
  ]);

  const phase = phases.find((candidate) => candidate.index === checkpoint.phase) ?? null;
  const result = getResult({ detail, payload, savedScore });
  const reward = getCheckpointReward({ counts, ...checkpoint });
  const won = result?.passed && isTricksterDuel(checkpoint);
  const weekly = checkpoint.weeklyActivity === "trickster";
  const canRetry = weekly ? isWeeklyRematchOffered(block) : isTricksterDuel(checkpoint);

  return {
    checkpoint: {
      answeredQuestions: detail.answeredQuestions,
      blockId,
      checklist: checkpoint.mock ? [...EXAM_DAY_CHECKLIST] : [],
      endedWithoutQuestions: payload.checkpointAbandoned,
      kind: checkpoint.kind,
      mock: checkpoint.mock,
      nextPhase:
        phase && checkpoint.kind !== "weekly"
          ? (phases.find((next) => next.index === phase.index + 1) ?? null)
          : null,
      passMark: getAskablePassMark({ payload, questions: detail.block.questions }),
      phase,
      planItemId,
      questions: detail.questions,
      reinforcementLessons: reinforcement.length,
      rematch: checkpoint.rematch,
      result,
      retry: canRetry
        ? getRetry({
            goal: studySession.goal,
            item,
            onPath,
            playedOn: studySession.localDate,
            result,
            weekly,
          })
        : null,
      reward: won ? getWonReward(reward, { brainPower: detail.block.brainPower, payload }) : reward,
      ...(checkpoint.weeklyActivity && { weeklyActivity: checkpoint.weeklyActivity }),
      sessionId: block.sessionId,
      status: detail.block.status,
      timeLimitMinutes: checkpoint.timeLimitMinutes,
      title: detail.block.title,
      trueFalseLabels: detail.trueFalseLabels,
    },
    status: "ready",
  };
}
