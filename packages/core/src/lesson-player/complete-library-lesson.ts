import "server-only";
import { type LearningEvent, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { getLearnerTimeZone } from "../learner/_utils/goal-time-zone";
import { type LearnerScope, toLearnerScope } from "../learner/_utils/learner-scope";
import { loadLessonPlanSkillIds } from "../learner/_utils/lesson-plan-skills";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { type OnboardingMissionKey } from "../onboarding-missions/catalog";
import { loadOnboardingMissionsView } from "../onboarding-missions/onboarding-missions-view";
import { toSiteResult } from "../sessions/_utils/site-results";
import { scoreLessonAnswers } from "../sessions/score-lesson-answers";
import { countLessonTakesMovedPast } from "../spoken-takes/_utils/count-held-takes";
import { getLearnerSession } from "../users/get-session";
import { findOptionalStepIds, loadCompletionSteps } from "./_utils/completion-steps";
import { announceFinishedRun, finishLessonRun } from "./_utils/finish-lesson-run";
import { isOwnExplanation } from "./_utils/lesson-rows";
import {
  findCountedGoals,
  findLessonRun,
  getRunStudySessionId,
  toSittings,
} from "./_utils/lesson-runs";
import {
  type LessonProgress,
  type RunCompletion,
  withStudyBlock,
} from "./_utils/lesson-study-block";
import { loadPlayedLesson } from "./_utils/load-played-lesson";
import { findOwedPlanReveal } from "./_utils/owed-plan-reveal";
import { fallbackSkillIds, loadLessonAttempts } from "./_utils/plan-skill-review";
import { practiceAnswers } from "./_utils/practice-answers";
import { readDeferredStepIds } from "./_utils/unchecked-answers";
import { type LibraryLessonCompletionInput } from "./completion-input-contract";
import { type LibraryLessonCompletion } from "./contract";
import { tallyLessonRun } from "./lesson-run";
import { lessonPlacementOfferSchema } from "./placement-offer-contract";

export type LibraryLessonCompletionOutcome =
  | { completion: LibraryLessonCompletion; status: "completed" }
  | { missingTimeline?: { sessionId: string | null }; status: "invalid" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Retries must use the saved outcome without counting the run twice. */
async function readFinishedRun({
  run,
  userId,
}: {
  run: LearningEvent;
  userId: string;
}): Promise<RunCompletion> {
  const progress = await prisma.userProgress.findUnique({
    select: { totalBrainPower: true },
    where: { userId },
  });

  return {
    brainPower: run.brainPower,
    correctCount: run.correctAnswers,
    energyDelta: run.energyDelta,
    incorrectCount: run.incorrectAnswers,
    isFirstCompletion: run.kind === "lesson",
    seconds: run.seconds,
    totalBrainPower: Number(progress?.totalBrainPower ?? 0),
  };
}

/** On a company's site, the Brain Power in all is what was earned with that company. */
async function toSiteCompletion(
  learner: LearnerScope,
  completion: Awaited<ReturnType<typeof withStudyBlock>>,
): Promise<Awaited<ReturnType<typeof withStudyBlock>>> {
  const goalIds = await findCountedGoals(prisma, learner);

  if (!goalIds) {
    return completion;
  }

  const earned = await prisma.learningEvent.aggregate({
    _sum: { brainPower: true },
    where: { goalId: { in: goalIds }, userId: learner.userId },
  });

  return {
    ...toSiteResult(learner, completion),
    studyBlock: completion.studyBlock && toSiteResult(learner, completion.studyBlock),
    totalBrainPower: earned._sum.brainPower ?? 0,
  };
}

async function dismissOffer({ runId, userId }: { runId: string; userId: string }): Promise<void> {
  await prisma.$executeRaw`
      UPDATE learning_events
      SET content_ids = content_ids - 'placementOffer'
      WHERE id = ${runId}::uuid AND user_id = ${userId}::uuid
        AND content_ids ? 'placementOffer'
    `;
}

function readOffer(run: LearningEvent) {
  return isJsonObject(run.contentIds)
    ? lessonPlacementOfferSchema.safeParse(run.contentIds.placementOffer).data
    : undefined;
}

async function prepareCompletion({
  input,
  lessonId,
  organizationId,
  receivedAt,
  run,
  userId,
}: {
  input: LibraryLessonCompletionInput;
  lessonId: string;
  organizationId?: string;
  receivedAt: Date;
  run: LearningEvent;
  userId: string;
}) {
  if (run.endedAt) {
    const lesson = await prisma.lesson.findFirst({
      select: { targetLanguage: true },
      where: { id: lessonId, ...libraryRowsVisibleTo(userId) },
    });

    if (!lesson) {
      return { status: "notFound" as const };
    }

    if (input.dismissPlacementOffer) {
      await dismissOffer({ runId: run.id, userId });
    }

    return { lesson, status: "saved" as const };
  }

  if (input.dismissPlacementOffer) {
    return { status: "invalid" as const };
  }

  await countLessonTakesMovedPast({ lessonId, receivedAt, replayed: false, userId });

  const { lesson, sittings, skippedWritingStepIds, uncheckedStepIds } = await loadPlayedLesson({
    lessonId,
    organizationId,
    run,
    skippedWritingStepIds: input.skippedWritingStepIds,
    unplayableStepIds: input.unplayableStepIds,
    userId,
  });

  if (!lesson) {
    return { status: "notFound" as const };
  }

  const completionSteps = await loadCompletionSteps({
    lesson,
    runStartedAt: run.startedAt,
    skippedWritingStepIds,
    uncheckedStepIds,
    unplayableStepIds: input.unplayableStepIds,
    userId,
  });

  return completionSteps
    ? { completionSteps, lesson, sittings, skippedWritingStepIds, status: "ready" as const }
    : { status: "invalid" as const };
}

function tallyCompletion({
  attempts,
  completedStepIds,
  completionSteps,
}: {
  attempts: Awaited<ReturnType<typeof loadLessonAttempts>>;
  completedStepIds: ReadonlySet<string>;
  completionSteps: NonNullable<Awaited<ReturnType<typeof loadCompletionSteps>>>;
}) {
  const optionalStepIds = findOptionalStepIds({ answers: attempts, completionSteps });

  const tally = tallyLessonRun({
    attempts,
    completedStepIds,
    optionalStepIds,
    steps: completionSteps.steps,
  });

  const missingTimeline =
    !tally.isComplete &&
    completionSteps.steps.some(
      (step) =>
        step.isInteractiveTimeline &&
        !optionalStepIds.has(step.id) &&
        !attempts.some((attempt) => attempt.stepId === step.id),
    );

  return { missingTimeline, tally };
}

/** Requires all answerable screens completed or a valid skip; late numbered-picture screens are optional. Retries return the saved outcome without recounting. */
export async function completeLibraryLesson({
  input,
  lessonId,
}: {
  input: LibraryLessonCompletionInput;
  lessonId: string;
}): Promise<LibraryLessonCompletionOutcome> {
  // Capture arrival before authentication can reorder it against spoken takes said meanwhile.
  const receivedAt = new Date();
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(lessonId) || !isUuid(input.runId)) {
    return { status: "notFound" };
  }

  const learner = toLearnerScope(session);
  const { organizationId, userId } = learner;

  const run = await findLessonRun({ lessonId, organizationId, runId: input.runId, userId });

  if (!run) {
    return { status: "notFound" };
  }

  const [ready, timeZone] = await Promise.all([
    prepareCompletion({ input, lessonId, organizationId, receivedAt, run, userId }),
    getLearnerTimeZone({ timeZone: input.timeZone, userId }),
  ]);

  if (ready.status === "notFound" || ready.status === "invalid") {
    return ready;
  }

  const { lesson } = ready;

  const settle = async (
    closedRun: LearningEvent,
    completion: RunCompletion,
    progress?: LessonProgress,
    placementOffer?: LibraryLessonCompletion["placementOffer"],
    onboardingFinished: OnboardingMissionKey[] = [],
  ): Promise<LibraryLessonCompletion> => {
    const [settled, planReveal] = await Promise.all([
      withStudyBlock({ completion, progress, run: closedRun, timeZone, userId }),
      findOwedPlanReveal({ goalId: closedRun.goalId, lessonId, userId }),
    ]);

    const onboardingMissions =
      settled.studyBlock?.onboardingMissions ??
      (await loadOnboardingMissionsView({
        finished: onboardingFinished,
        goalId: closedRun.goalId,
        userId,
      }));

    const shown = await toSiteCompletion(learner, settled);

    return inLearnerScript(
      { ...shown, ...(placementOffer && { placementOffer }), onboardingMissions, planReveal },
      { fresh: true, language: lesson.targetLanguage, userId },
    );
  };

  if (ready.status === "saved") {
    return {
      completion: await settle(
        run,
        await readFinishedRun({ run, userId }),
        undefined,
        input.dismissPlacementOffer ? undefined : readOffer(run),
      ),
      status: "completed",
    };
  }

  const { completionSteps, sittings, skippedWritingStepIds } = ready;
  const attempts = await loadLessonAttempts({ sittings, steps: completionSteps.steps, userId });

  const completedStepIds = new Set(
    practiceAnswers(sittings).flatMap((item) => (item.retryOf ? [] : [item.stepId])),
  );

  const { missingTimeline, tally } = tallyCompletion({
    attempts,
    completedStepIds,
    completionSteps,
  });

  if (!tally.isComplete) {
    return missingTimeline
      ? { missingTimeline: { sessionId: getRunStudySessionId(run) }, status: "invalid" }
      : { status: "invalid" };
  }

  const [{ brainPower: answerPoints }, heldSkillIds] = await Promise.all([
    scoreLessonAnswers({ answers: attempts, sittings: toSittings(sittings), userId }),
    isOwnExplanation(ready.lesson)
      ? new Map<string, string[]>()
      : loadLessonPlanSkillIds({ lessonIds: [lessonId], userId }),
  ]);

  const finished = await finishLessonRun({
    answerPoints,
    answers: attempts,
    deferredStepIds: readDeferredStepIds(sittings).filter((id) => !completedStepIds.has(id)),
    identityKey: ready.lesson.identityKey,
    lessonId,
    planSkillIds: fallbackSkillIds({
      completedStepIds,
      firstSkillId: ready.lesson.skills[0]?.skillId,
      planSkillIds: heldSkillIds.get(lessonId) ?? [],
      steps: completionSteps.steps,
    }),
    run,
    skippedWritingStepIds,
    tally,
    teachingSkillIds: ready.lesson.skills.map(({ skillId }) => skillId),
    timeZone,
    userId,
  });

  announceFinishedRun({ finished, lessonId, run, userId });

  const closedRun = await prisma.learningEvent.findUniqueOrThrow({ where: { id: run.id } });

  return {
    completion: await settle(
      closedRun,
      finished?.completion ?? (await readFinishedRun({ run: closedRun, userId })),
      finished?.progress,
      finished ? finished.placementOffer : readOffer(closedRun),
      finished?.onboardingFinished,
    ),
    status: "completed",
  };
}
