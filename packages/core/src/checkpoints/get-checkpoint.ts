import "server-only";
import { type Goal, type LearningEvent, type PlanItem, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { countChallengeWins, findChallengeWin } from "../milestones/_utils/challenge-wins";
import { listAvailableGlasses } from "../milestones/_utils/owned-glasses";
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
  playedOn,
  result,
  weekly,
}: {
  goal: Goal | null;
  item: Pick<PlanItem, "status"> | null;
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

  const today = getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) });

  if (weekly) {
    return getFightWeek({ scheduledFor: today }) === getFightWeek({ scheduledFor: playedOn })
      ? "open"
      : null;
  }

  return playedOn.getTime() === today.getTime() ? "tomorrow" : "open";
}

async function loadPhases(goalId: string | null): Promise<CheckpointPhase[]> {
  if (!goalId) {
    return [];
  }

  const plan = await prisma.plan.findUnique({ select: { phases: true }, where: { goalId } });

  return parsePlanPhases(plan?.phases).map((phase, index) => ({ index, name: phase.name }));
}

async function getResult({
  detail,
  payload,
  savedScore,
  userId,
}: {
  detail: BlockDetail;
  payload: BlockPayload;
  savedScore: Pick<LearningEvent, "correctAnswers" | "incorrectAnswers"> | null;
  userId: string;
}): Promise<CheckpointView["result"]> {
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

  const duel = payload.checkpoint && isTricksterDuel(payload.checkpoint);
  const settled = duel ? payload.milestoneReward : null;

  const passed =
    (settled && payload.storyFacts?.opening.kind === "done") ||
    (settled?.bossWon ?? hasPassedCheckpoint({ correct, passMark: getPassMark(total) }));

  const wins = duel && passed ? await getDuelWins(payload, userId) : undefined;

  return { correct, passed, total, ...(wins !== undefined && { wins }) };
}

function getWonReward(
  reward: CheckpointView["reward"],
  { brainPower, payload }: { brainPower: number; payload: BlockPayload },
): CheckpointView["reward"] {
  return payload.storyFacts?.opening.kind === "done"
    ? { badge: false, brainPower, glasses: null, phaseComplete: false }
    : { ...reward, brainPower };
}

async function getDuelWins(payload: BlockPayload, userId: string): Promise<number | undefined> {
  const opening = payload.story?.beats[0] ?? payload.storyFacts?.opening;

  if (opening?.kind === "done" || !payload.planItemId) {
    return;
  }

  if (opening?.kind === "duelOutcome" && opening.wins !== undefined) {
    return opening.wins;
  }

  const receipt = await findChallengeWin({ planItemId: payload.planItemId, userId });
  return receipt ? countChallengeWins(userId, prisma, receipt) : undefined;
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

  const [detail, phases, glasses, item, reinforcement, savedScore] = await Promise.all([
    loadStudyBlock(owned),
    loadPhases(studySession.goalId),
    listAvailableGlasses(userId),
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
  const result = await getResult({ detail, payload, savedScore, userId });
  const reward = getCheckpointReward({ ...checkpoint, owned: glasses });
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
