import "server-only";
import { type Goal, type SpokenTakeWhereInput, prisma } from "@zoonk/db";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../cache/tags";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { celebrateProgress } from "../milestones/celebrate-progress";
import { assembleStory, withLiveAwards } from "../sessions/_utils/completion-story";
import { type MissionMomentView } from "../sessions/completion-contract";
import { type CompletionStory } from "../sessions/completion-story-contract";
import { finishStudyBlockFor } from "../sessions/finish-study-block";
import { loadMissionMoment } from "../sessions/missions/mission-moment";
import { settleLearnerMissions } from "../sessions/missions/settle-learner-missions";
import { type ProgressCelebration } from "../sessions/progress-celebration";
import { type GoalNext } from "../stops/goal-next-contract";
import { getSession } from "../users/get-session";
import { findPracticeMock, mockMistakeWhere } from "./_utils/mock-practice";
import { findPracticeBlock, markUncheckedBlockMistakes } from "./_utils/practice-block";
import { readPracticeMistakeId } from "./_utils/practice-claim";
import { hasPracticeRemaining } from "./_utils/practice-entries";
import { closePracticeRound, completionRound } from "./_utils/practice-round";
import {
  getPracticeGlasses,
  loadPracticeAnswers,
  loadRecordedBlockPractice,
  practiceRunCutoff,
} from "./_utils/practice-runs";
import { loadPracticeUpNext } from "./_utils/practice-up-next";
import { resolveHeldAnswers } from "./_utils/resolve-held-answers";
import { getPracticeStoryOpening, settleLockedPracticeRun } from "./_utils/settle-practice-run";
import { visibleMistakeWhere } from "./_utils/visible-mistake";
import { type MistakePracticeFinishInput } from "./contract";
import { getPracticeTimeZone } from "./mistake-availability";
import { settleActivityOnboardingMissions } from "../onboarding-missions/activity-onboarding-missions";
import { type OnboardingMissionsView } from "../onboarding-missions/onboarding-missions-contract";

type MistakePracticeSummary = ProgressCelebration & {
  brainPower: number;
  correct: number;
  /** What comes next in the run's goal, or the learner's open goal, once the run has ended; absent before, and with no active goal. */
  goalNext?: GoalNext;
  hasMorePractice: boolean;
  /** The missions the run completed, for the end of its screen; null when it completed none. */
  missionMoment: MissionMomentView | null;
  onboardingMissions: OnboardingMissionsView | null;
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

    return matches === answerMistakes.size;
  }

  return true;
}

/** A run whose every answer counted as nothing, disputed or dropped, still finishes empty. */
function getPracticeId({
  answers,
  block,
  uncountedIds,
}: {
  answers: readonly { id: string }[] | null;
  block: Awaited<ReturnType<typeof findPracticeBlock>>;
  uncountedIds: readonly string[];
}): string | undefined {
  return block?.block.id ?? answers?.[0]?.id ?? uncountedIds[0];
}

type PracticeSettlement = {
  heldScope?: "named" | "none";
  input: MistakePracticeFinishInput;
  sweep?: { answeredAt: Date; held: SpokenTakeWhereInput };
  userId: string;
};

async function loadCompletionScope({ heldScope, input, sweep, userId }: PracticeSettlement) {
  const since = practiceRunCutoff(sweep?.answeredAt ?? new Date());

  const membership = await completionRound(input, userId);

  if (!membership) {
    return { status: "invalid" as const };
  }

  const { round, answerIds } = membership;

  const held = await resolveHeldAnswers({
    held: sweep?.held ?? { createdAt: { gte: since } },
    heldScope,
    input: { ...input, answerIds },
    sweep: Boolean(sweep),
    userId,
  });

  const { blockId, mockId } = input;

  const [block, mock, answers] = await Promise.all([
    blockId ? findPracticeBlock({ blockId, userId }) : null,
    mockId ? findPracticeMock({ mockId, userId }) : null,
    loadPracticeAnswers({ answerIds: held.answerIds, since, userId }),
  ]);

  if (!validScope(input, block, mock)) {
    return { status: "notFound" as const };
  }

  const scope = block ? block.session : mock;
  const goal = scope ? scope.goal : await resolveGoal({ goalId: input.goalId, userId });

  if (goal === "notFound") {
    return { status: "notFound" as const };
  }

  const practiceId =
    getPracticeId({ answers, block, uncountedIds: held.uncountedIds }) ?? round?.id;

  if (!answers || !practiceId) {
    return { status: "invalid" as const };
  }

  if (!(await answersMatchScope({ answers, block, mockId, userId }))) {
    return { status: "invalid" as const };
  }

  return { answers, block, goal, practiceId, round, status: "ready" as const };
}

async function buildPracticeStory({
  missionMoment,
  scope,
  settled,
  timeZone,
  userId,
}: {
  missionMoment: Awaited<ReturnType<typeof loadMissionMoment>>;
  scope: Extract<Awaited<ReturnType<typeof loadCompletionScope>>, { status: "ready" }>;
  settled: Awaited<ReturnType<typeof settlePracticeRun>>;
  timeZone: string;
  userId: string;
}): Promise<CompletionStory> {
  const { answers } = scope;
  const { completedAt, runId, storyProgress } = settled;
  const completionId = runId ?? scope.practiceId;
  const opening = getPracticeStoryOpening({ answers, completionId, settled });

  const earnedStory = await assembleStory(prisma, {
    completionId,
    facts: { glasses: getPracticeGlasses(answers), opening },
    missions: missionMoment
      ? { completed: missionMoment.completed, offered: missionMoment.missions }
      : undefined,
    progress: storyProgress,
    userId,
  });

  return withLiveAwards({
    completedAt: completedAt ?? answers.at(-1)?.answeredAt ?? null,
    story: earnedStory,
    timeZone,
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
 * a notebook run the learner left after that take. The sweep validates answers relative to the
 * held answer and counts only takes old enough to sweep.
 */
export async function settleMistakePractice(
  settlement: PracticeSettlement,
): Promise<Exclude<FinishMistakePracticeResult, { status: "unauthorized" }>> {
  const { input, userId } = settlement;
  const scope = await loadCompletionScope(settlement);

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
    settleDay: () => settleLearnerMissions({ source: source ?? undefined, timeZone, userId }),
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

  const [hasMorePractice, missionMoment, upNext] = await Promise.all([
    hasPracticeRemaining({ goal, input, timeZone, userId }),
    source ? loadMissionMoment({ source, timeZone, userId }) : null,
    loadPracticeUpNext({ ended: input.ended, goal, known: completion?.goalNext, timeZone, userId }),
  ]);

  const story =
    completion?.story ??
    (await buildPracticeStory({ missionMoment, scope, settled, timeZone, userId }));

  if (input.ended && !(await closePracticeRound(scope.round))) {
    return { status: "invalid" };
  }

  const onboardingMissions = await settleActivityOnboardingMissions({ goalId: goal?.id, userId });
  const missions = { missionMoment, onboardingMissions };

  return {
    result: { ...result, ...celebration, ...upNext, ...missions, hasMorePractice, story },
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

function validScope(
  input: MistakePracticeFinishInput,
  block: Awaited<ReturnType<typeof findPracticeBlock>>,
  mock: Awaited<ReturnType<typeof findPracticeMock>>,
) {
  if (input.mockId) {
    return Boolean(mock && !input.blockId);
  }

  return (
    !input.blockId || Boolean(block && (!input.goalId || block.session.goalId === input.goalId))
  );
}
