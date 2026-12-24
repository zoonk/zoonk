import "server-only";
import { type LearningEvent, type PlanItem, and, jsonAt, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { MOCK_CHECKLIST } from "../exams/mocks/mock-checklist";
import { countChallengeWins, findChallengeWin } from "../milestones/_utils/challenge-wins";
import { listAvailableGlasses } from "../milestones/_utils/owned-glasses";
import { loadPathItems } from "../plans/path/path-items";
import { listPathStages } from "../plans/path/path-stages";
import { findOwnedStudyBlock } from "../sessions/_utils/study-session-access";
import { type BlockPayload, readBlockPayload } from "../sessions/block-payload";
import { isTricksterDuel } from "../sessions/brain-power";
import { loadStudyBlock } from "../sessions/get-study-block";
import { getLearnerSession } from "../users/get-session";
import { getAskablePassMark } from "./_utils/checkpoint-outcome";
import { loadCheckpointReinforcement } from "./_utils/checkpoint-reinforcement";
import { getCheckpointReview } from "./_utils/checkpoint-review";
import { type CheckpointView } from "./checkpoint-contract";
import { getCheckpointReward } from "./checkpoint-reward";
import { getPassMark, hasPassedCheckpoint } from "./checkpoint-rules";

export type CheckpointResult =
  | { checkpoint: CheckpointView; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

async function findCheckpointBlock({ blockId, userId }: { blockId: string; userId: string }) {
  if (!isUuid(blockId)) {
    return null;
  }

  return prisma.orm.public.StudySessionBlock.where((row) =>
    and(
      row.id.eq(blockId),
      row.kind.eq("checkpoint"),
      row.session.some((entry) => entry.userId.eq(userId)),
    ),
  ).first();
}

function getRetry({
  item,
  result,
}: {
  item: Pick<PlanItem, "status"> | null;
  /** A path has no days, so a fight that wasn't won is open again right away. */
  result: CheckpointView["result"];
}): CheckpointView["retry"] {
  if (!result || result.passed || !item) {
    return null;
  }

  if (item.status === "done") {
    return "passed";
  }

  return item.status === "testedOut" ? null : "open";
}

async function findFightStage({
  goalId,
  planItemId,
}: {
  goalId: string | null;
  planItemId: string | null;
}): Promise<number | null> {
  const items = goalId && planItemId ? await loadPathItems({ goalId }) : null;

  return (
    listPathStages(items ?? []).find(({ end }) => end?.kind === "boss" && end.id === planItemId)
      ?.number ?? null
  );
}

function savedDuel(payload: BlockPayload) {
  const opening = payload.storyFacts?.opening ?? payload.story?.beats[0];

  return opening?.kind === "duelOutcome" ? opening : null;
}

async function getResult({
  loaded: { detail, items, storedAnswers },
  payload,
  savedScore,
  userId,
}: {
  loaded: Awaited<ReturnType<typeof loadStudyBlock>>;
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

  const answers = payload.checkpoint?.mock
    ? undefined
    : getCheckpointReview({ attempts: storedAnswers, blockId: detail.block.id, items, payload });

  return {
    answers,
    brainPower: detail.block.brainPower,
    correct,
    passed,
    total,
    ...(wins !== undefined && { wins }),
  };
}

function getWonReward(
  reward: CheckpointView["reward"],
  { brainPower, payload }: { brainPower: number; payload: BlockPayload },
): CheckpointView["reward"] {
  return payload.storyFacts?.opening.kind === "done"
    ? { badge: false, brainPower, glasses: null }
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

/** Requires ownership of the block; only completed checkpoints include a review. */
export async function getCheckpoint(blockId: string): Promise<CheckpointResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const checkpointBlock = await findCheckpointBlock({ blockId, userId });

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

  const [loaded, stage, glasses, item, reinforcement, savedScore] = await Promise.all([
    loadStudyBlock(owned),
    findFightStage({ goalId: studySession.goalId, planItemId }),
    listAvailableGlasses(userId),
    planItemId && isUuid(planItemId)
      ? prisma.orm.public.PlanItem.where({ id: planItemId }).first()
      : null,
    loadCheckpointReinforcement({ block, userId }),
    block.status === "completed"
      ? prisma.orm.public.LearningEvent.where((row, tools) =>
          and(
            jsonAt(tools, row.contentIds, ["studySessionBlockId"]).eq(blockId),
            row.endedAt.isNotNull(),
            row.kind.in(["checkpoint", "mock"]),
            row.userId.eq(userId),
          ),
        ).first()
      : null,
  ]);

  const { detail } = loaded;
  const result = await getResult({ loaded, payload, savedScore, userId });
  const reward = getCheckpointReward({ ...checkpoint, owned: glasses });
  const canRetry = isTricksterDuel(checkpoint);
  const won = canRetry && result?.passed;

  return {
    checkpoint: {
      answeredQuestions: detail.answeredQuestions,
      blockId,
      checklist: checkpoint.mock ? [...MOCK_CHECKLIST] : [],
      endedWithoutQuestions: payload.checkpointAbandoned,
      kind: checkpoint.kind,
      mock: checkpoint.mock,
      passMark:
        savedDuel(payload)?.passMark ??
        getAskablePassMark({ payload, questions: detail.block.questions }),
      planItemId,
      questions: detail.questions,
      reinforcementLessons: reinforcement.length,
      rematch: checkpoint.rematch,
      result,
      retry: canRetry ? getRetry({ item, result }) : null,
      reward: won ? getWonReward(reward, { brainPower: detail.block.brainPower, payload }) : reward,
      sessionId: block.sessionId,
      stage,
      status: detail.block.status,
      timeLimitMinutes: checkpoint.timeLimitMinutes,
      title: detail.block.title,
      trueFalseLabels: detail.trueFalseLabels,
    },
    status: "ready",
  };
}
