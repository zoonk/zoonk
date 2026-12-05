import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../cache/tags";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { celebrateProgress } from "../milestones/celebrate-progress";
import { assembleStory, withLiveAwards } from "../sessions/_utils/completion-story";
import { type MissionMomentView } from "../sessions/completion-contract";
import {
  type StudyCompletionQueue,
  studyCompletionQueueSchema,
} from "../sessions/completion-queue-contract";
import { type CompletionStory } from "../sessions/completion-story-contract";
import { finishStudyBlockFor } from "../sessions/finish-study-block";
import { loadMissionMomentFacts } from "../sessions/missions/mission-moment";
import { settleLearnerMissions } from "../sessions/missions/settle-learner-missions";
import { type ProgressCelebration } from "../sessions/progress-celebration";
import { countHeldTakes } from "../spoken-takes/_utils/count-held-takes";
import { getSession } from "../users/get-session";
import { findPracticeMock, mockMistakeWhere } from "./_utils/mock-practice";
import { findPracticeBlock, markUncheckedBlockMistakes } from "./_utils/practice-block";
import { readPracticeMistakeId } from "./_utils/practice-claim";
import { hasPracticeRemaining } from "./_utils/practice-entries";
import { loadPracticeAnswers, loadRecordedBlockPractice } from "./_utils/practice-runs";
import { getPracticeStoryOpening, settleLockedPracticeRun } from "./_utils/settle-practice-run";
import { visibleMistakeWhere } from "./_utils/visible-mistake";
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

async function resolveGoal({
  goalId,
  userId,
}: {
  goalId: string | undefined;
  userId: string;
}): Promise<Goal | "notFound" | null> {
  if (!goalId) {
    return null;
  }

  const owned = await findGoalFor({ goalId, userId });
  return owned.status === "ready" ? owned.goal : "notFound";
}

function settlePracticeRun({
  block,
  ...input
}: Parameters<typeof settleLockedPracticeRun>[1] & {
  block: Awaited<ReturnType<typeof findPracticeBlock>>;
}) {
  return writeLearnerChange({ userId: input.userId }, async (tx) => {
    const answers = block
      ? await loadRecordedBlockPractice(tx, block.block, input.userId)
      : input.answers;

    const result = await settleLockedPracticeRun(tx, { ...input, answers });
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
      where: {
        ...visibleMistakeWhere,
        ...(await mockMistakeWhere({ mockId, userId })),
        id: { in: [...answerMistakes] },
      },
    });

    if (matches !== answerMistakes.size) {
      return false;
    }
  }

  return true;
}

/**
 * The run's held takes count first, since the learner moved past them; a take the learner
 * disputed is no answer at all.
 */
async function resolveHeldAnswers({
  input,
  userId,
}: {
  input: MistakePracticeFinishInput;
  userId: string;
}): Promise<{ answerIds: string[]; disputedIds: string[] }> {
  const named = input.answerIds.length > 0 ? [{ id: { in: input.answerIds } }] : [];
  const inBlock = input.blockId ? [{ practiceBlockId: input.blockId }] : [];

  await countHeldTakes({ userId, where: { OR: [...named, ...inBlock], surface: "replay" } });

  const disputed =
    input.answerIds.length > 0
      ? await prisma.spokenTake.findMany({
          select: { id: true },
          where: { disputedAt: { not: null }, id: { in: input.answerIds }, userId },
        })
      : [];

  const disputedIds = disputed.map((take) => take.id);

  return { answerIds: input.answerIds.filter((id) => !disputedIds.includes(id)), disputedIds };
}

/** A run whose every answer was disputed still finishes, with nothing counted. */
function getPracticeId({
  answers,
  block,
  disputedIds,
}: {
  answers: readonly { id: string }[] | null;
  block: Awaited<ReturnType<typeof findPracticeBlock>>;
  disputedIds: readonly string[];
}): string | undefined {
  return block?.block.id ?? answers?.[0]?.id ?? disputedIds[0];
}

async function loadCompletionScope(
  input: MistakePracticeFinishInput,
  userId: string,
  disputedIds: readonly string[],
) {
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
  const goal = scope ? scope.goal : await resolveGoal({ goalId: input.goalId, userId });

  if (goal === "notFound") {
    return { status: "notFound" as const };
  }

  const practiceId = getPracticeId({ answers, block, disputedIds });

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
  const { answers } = scope;
  const { completedAt, runId, storyProgress } = settled;
  const missionMoment = missionFacts?.moment ?? null;
  const completionId = runId ?? scope.practiceId;
  const opening = getPracticeStoryOpening({ answers, completionId, settled });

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
}) {
  await markUncheckedBlockMistakes({
    blockId: block.block.id,
    mistakeIds: unplayableMistakeIds,
    userId,
  });

  const finished = await finishStudyBlockFor({
    blockId: block.block.id,
    input: { timeZone },
    sessionId: block.session.id,
    userId,
  });

  return finished.status === "ready" ? finished.completion : null;
}

/**
 * Internal: `userId` must come from a session, or a held take's own row when the daily sweep settles
 * a notebook run the learner left after that take.
 */
export async function settleMistakePractice({
  input,
  userId,
}: {
  input: MistakePracticeFinishInput;
  userId: string;
}): Promise<Exclude<FinishMistakePracticeResult, { status: "unauthorized" }>> {
  const held = await resolveHeldAnswers({ input, userId });

  const scope = await loadCompletionScope(
    { ...input, answerIds: held.answerIds },
    userId,
    held.disputedIds,
  );

  if (scope.status !== "ready") {
    return scope;
  }

  const { answers, block, goal } = scope;
  const timeZone = await getPracticeTimeZone({ goal, timeZone: input.timeZone, userId });

  const settled = await settlePracticeRun({
    answers,
    block,
    goalId: goal?.id ?? null,
    timeZone,
    userId,
  });

  const { counted, progress, result, runId, storyProgress } = settled;

  const completion = block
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

  const story =
    completion?.story ?? (await buildPracticeStory({ missionFacts, scope, settled, userId }));

  const queue = completion ? studyCompletionQueueSchema.parse(completion) : null;

  const missionMoment = missionFacts?.moment ?? null;

  return {
    result: { ...result, ...celebration, hasMorePractice, missionMoment, queue, story },
    status: "ready",
  };
}

/** Send every answer so far after each answer and once more with ended=true on stop; retries count only fresh answers. */
export async function finishMistakePractice(
  input: MistakePracticeFinishInput,
): Promise<FinishMistakePracticeResult> {
  const session = await getSession();

  return session
    ? settleMistakePractice({ input, userId: session.user.id })
    : { status: "unauthorized" };
}
