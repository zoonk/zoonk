import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { celebrateProgress } from "../milestones/celebrate-progress";
import { assembleStory, withLiveAwards } from "../sessions/_utils/completion-story";
import { type MissionMomentView } from "../sessions/completion-contract";
import {
  type StudyCompletionQueue,
  studyCompletionQueueSchema,
} from "../sessions/completion-queue-contract";
import { type CompletionStory } from "../sessions/completion-story-contract";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { loadMissionMomentFacts } from "../sessions/missions/mission-moment";
import { settleLearnerMissions } from "../sessions/missions/settle-learner-missions";
import { type ProgressCelebration } from "../sessions/progress-celebration";
import { doneBeat } from "../sessions/story-facts";
import { getSession } from "../users/get-session";
import { findPracticeMock, mockMistakeWhere } from "./_utils/mock-practice";
import { findPracticeBlock, markUncheckedBlockMistakes } from "./_utils/practice-block";
import { readPracticeMistakeId } from "./_utils/practice-claim";
import { hasPracticeRemaining } from "./_utils/practice-entries";
import { loadPracticeAnswers, readFixedMistakeIds } from "./_utils/practice-runs";
import { settleLockedPracticeRun } from "./_utils/settle-practice-run";
import { type MistakePracticeFinishInput } from "./contract";
import { getPracticeTimeZone } from "./mistake-availability";

type MistakePracticeSummary = ProgressCelebration & {
  brainPower: number;
  correct: number;
  hasMorePractice: boolean;
  /** The missions the run completed, for the end of its screen; null when it completed none. */
  missionMoment: MissionMomentView | null;
  queue: StudyCompletionQueue | null;
  seconds: number;
  story: CompletionStory;
  total: number;
};

export type FinishMistakePracticeResult =
  | { result: MistakePracticeSummary; status: "ready" }
  | { status: "invalid" }
  | { status: "notFound" }
  | { status: "unauthorized" };

async function resolveGoal(goalId: string | undefined): Promise<Goal | "notFound" | null> {
  if (!goalId) {
    return null;
  }

  const owned = await findOwnedGoal(goalId);
  return owned.status === "ready" ? owned.goal : "notFound";
}

function settlePracticeRun(input: Parameters<typeof settleLockedPracticeRun>[1]) {
  return writeLearnerChange({ userId: input.userId }, async (tx) => {
    const result = await settleLockedPracticeRun(tx, input);
    return result.counted ? result : unchanged(result);
  });
}

async function answersMatchScope({
  answers,
  block,
  mockId,
  userId,
}: {
  answers: NonNullable<Awaited<ReturnType<typeof loadPracticeAnswers>>>;
  block: Awaited<ReturnType<typeof findPracticeBlock>>;
  mockId?: string;
  userId: string;
}) {
  const answerMistakes = new Set(answers.map(({ answer }) => readPracticeMistakeId(answer) ?? ""));

  if (block && [...answerMistakes].some((id) => !block.mistakeIds.includes(id))) {
    return false;
  }

  if (mockId) {
    const matches = await prisma.mistake.count({
      where: { ...(await mockMistakeWhere({ mockId, userId })), id: { in: [...answerMistakes] } },
    });

    if (matches !== answerMistakes.size) {
      return false;
    }
  }

  return true;
}

async function loadCompletionScope(input: MistakePracticeFinishInput, userId: string) {
  const { blockId, mockId } = input;

  const [block, mock, answers] = await Promise.all([
    blockId ? findPracticeBlock({ blockId, userId }) : null,
    mockId ? findPracticeMock({ mockId, userId }) : null,
    loadPracticeAnswers({ answerIds: input.answerIds, userId }),
  ]);

  if (
    (blockId && (!block || (input.goalId && block.session.goalId !== input.goalId))) ||
    (mockId && (!mock || blockId))
  ) {
    return { status: "notFound" as const };
  }

  const scope = block ? block.session : mock;
  const goal = scope ? scope.goal : await resolveGoal(input.goalId);

  if (goal === "notFound") {
    return { status: "notFound" as const };
  }

  const practiceId = block?.block.id ?? answers?.[0]?.id;

  if (!answers || !practiceId) {
    return { status: "invalid" as const };
  }

  if (!(await answersMatchScope({ answers, block, mockId, userId }))) {
    return { status: "invalid" as const };
  }

  return { answers, block, goal, practiceId, status: "ready" as const };
}

async function buildPracticeStory({
  missionFacts,
  scope,
  settled,
  userId,
}: {
  missionFacts: Awaited<ReturnType<typeof loadMissionMomentFacts>>;
  scope: Extract<Awaited<ReturnType<typeof loadCompletionScope>>, { status: "ready" }>;
  settled: Awaited<ReturnType<typeof settlePracticeRun>>;
  userId: string;
}): Promise<CompletionStory> {
  const { answers, block } = scope;
  const { completedAt, result, runAnswers, runId, storyProgress } = settled;
  const missionMoment = missionFacts?.moment ?? null;
  const completionId = block ? scope.practiceId : (runId ?? scope.practiceId);

  const practiced = [
    ...new Map([...runAnswers, ...answers].map((answer) => [answer.id, answer])).values(),
  ];

  const opening = {
    ...doneBeat({
      brainPower: result.brainPower,
      completionId,
      correct: practiced.filter(({ isCorrect }) => isCorrect).length,
      seconds: runId ? result.seconds : null,
      taskKind: "practice",
      total: practiced.length,
    }),
    mistakesFixed: new Set(practiced.flatMap(({ answer }) => readFixedMistakeIds(answer))).size,
  };

  const earnedStory = await assembleStory(prisma, {
    bonusReward: missionFacts?.fullMealReward,
    completionId,
    facts: { opening },
    missions: missionMoment
      ? {
          bonus: { amount: missionMoment.fullMeal.bonus, paid: missionMoment.fullMeal.paid },
          completed: missionMoment.completed,
          offered: missionMoment.missions,
        }
      : undefined,
    progress: storyProgress,
    userId,
  });

  return withLiveAwards({
    completedAt: completedAt ?? answers.at(-1)?.answeredAt ?? null,
    story: earnedStory,
    userId,
  });
}

async function finishPracticeBlock({
  block,
  timeZone,
  unplayableMistakeIds = [],
  userId,
}: {
  block: NonNullable<Awaited<ReturnType<typeof findPracticeBlock>>>;
  timeZone: string;
  unplayableMistakeIds?: string[];
  userId: string;
}): Promise<StudyCompletionQueue | null> {
  await markUncheckedBlockMistakes({
    blockId: block.block.id,
    mistakeIds: unplayableMistakeIds,
    userId,
  });

  const finished = await finishStudyBlock({
    blockId: block.block.id,
    input: { timeZone },
    sessionId: block.session.id,
  });

  return finished.status === "ready" ? studyCompletionQueueSchema.parse(finished.completion) : null;
}

/** Send every answer so far after each answer and once more with ended=true on stop; retries count only fresh answers. */
export async function finishMistakePractice(
  input: MistakePracticeFinishInput,
): Promise<FinishMistakePracticeResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const scope = await loadCompletionScope(input, userId);

  if (scope.status !== "ready") {
    return scope;
  }

  const { answers, block, goal } = scope;
  const timeZone = await getPracticeTimeZone({ goal, timeZone: input.timeZone, userId });

  const settled = await settlePracticeRun({ answers, goalId: goal?.id ?? null, timeZone, userId });

  const { counted, progress, result, runId, storyProgress } = settled;

  const queue = block
    ? await finishPracticeBlock({
        block,
        timeZone,
        unplayableMistakeIds: input.unplayableMistakeIds,
        userId,
      })
    : null;

  const source = runId ? { id: runId, kind: "mistakePractice" } : null;

  const celebration = await celebrateProgress({
    brainPowerRewards: storyProgress.map(({ brainPower }) => brainPower),
    progress,
    settleDay: source ? () => settleLearnerMissions({ source, timeZone, userId }) : undefined,
    userId,
  });

  // Answers count as they come, so a run's last finish usually has nothing new. It expires tags
  // anyway: only that drops the notebook the browser kept, which still shows what the run fixed.
  if (counted || input.ended) {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  if (input.ended && result.total > 0) {
    await trackLearnerEvents({
      events: [
        {
          name: "Mistake Practice Finished",
          properties: { correct: result.correct, questions: result.total },
        },
      ],
      goalId: goal?.id ?? null,
      userId,
    });
  }

  const [hasMorePractice, missionFacts] = await Promise.all([
    hasPracticeRemaining({ goal, input, timeZone, userId }),
    source ? loadMissionMomentFacts({ source, timeZone, userId }) : null,
  ]);

  const story = await buildPracticeStory({ missionFacts, scope, settled, userId });

  const missionMoment = missionFacts?.moment ?? null;

  return {
    result: { ...result, ...celebration, hasMorePractice, missionMoment, queue, story },
    status: "ready",
  };
}
