import "server-only";
import { type LearningEvent, type TransactionClient, foundRow } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { settleFinishedLesson } from "../../brands/billing/charges";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";
import { finishExplanations } from "../../goals/_utils/finish-explanations";
import { learnLessonWords } from "../../language/words/learn-lesson-words";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { oweLessonFigures } from "../../lesson-questions/figures/claim-figures";
import { getSecondTakeSkillId } from "../../library/second-takes/second-take-identity";
import { settleOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";
import {
  type CompletedLessonItems,
  completeLessonPlanItems,
  scheduleLessonCanDos,
} from "../../sessions/_utils/plan-items";
import { trackBlockCompleted } from "../../sessions/_utils/session-events";
import { readBlockPayload } from "../../sessions/block-payload";
import { EMPTY_OUTCOME, getAnswersEnergyDelta, getOutcomeBonus } from "../../sessions/brain-power";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { creditActivity } from "../../stats/credit-activity";
import { type FinishFacts, settleFinishedStop } from "../../stops/_utils/finish-facts";
import { type LessonRunTally } from "../lesson-run";
import { lessonPlacementOfferSchema } from "../placement-offer-contract";
import { recordSkippedWritingSteps } from "./completion-steps";
import { trackLessonCompleted } from "./lesson-events";
import { hasFinishedLessonBefore } from "./lesson-runs";
import { recordLessonStoryFacts } from "./lesson-story-facts";
import {
  completeRunBlock,
  isAskedRedoRun,
  isOutsidePlanReplay,
  lockRunBlock,
} from "./lesson-study-block";
import { type loadLessonAttempts, reviewLessonPlanSkills } from "./plan-skill-review";
import { readGoalOrganizationId } from "./resumable-run";
import { getLessonCompletionSeconds } from "./session-lesson-duration";
import { markTeachingBoundary } from "./teaching-boundary";

/** A lesson ends its stop in every goal that holds it; its story tells the goal it was studied in. */
async function settleLessonStops(
  tx: TransactionClient,
  {
    now,
    planItemIds,
    servedId,
    wasTodoIds,
  }: { now: Date; planItemIds: string[]; servedId: string | null; wasTodoIds: string[] },
): Promise<FinishFacts | null> {
  const ordered = planItemIds.toSorted((a, b) => Number(b === servedId) - Number(a === servedId));
  const finishes: FinishFacts[] = [];

  for (const itemId of ordered) {
    finishes.push(
      // oxlint-disable-next-line no-await-in-loop -- Each goal's stop settles in turn on the transaction's one connection.
      await settleFinishedStop(tx, {
        itemId,
        now,
        outcome: "done",
        wasTodo: wasTodoIds.includes(itemId),
      }),
    );
  }

  return finishes[0] ?? null;
}

/**
 * For a run already known to be the first in its own scope: on a company's run that counts the
 * company's finishes alone, and the company pays only for the first anywhere.
 */
async function isFirstAnywhere(
  tx: TransactionClient,
  { organizationId, ...run }: Parameters<typeof hasFinishedLessonBefore>[1],
): Promise<boolean> {
  return !organizationId || !(await hasFinishedLessonBefore(tx, run));
}

type FinishLessonRunInput = {
  answerPoints: number;
  answers: Awaited<ReturnType<typeof loadLessonAttempts>>;
  identityKey: string;
  lessonId: string;
  planSkillIds: readonly string[];
  run: LearningEvent;
  deferredStepIds: string[];
  skippedWritingStepIds: string[];
  stepIds: readonly string[];
  tally: LessonRunTally;
  teachingSkillIds: readonly string[];
  timeZone: string;
  userId: string;
};

/** Replays are reviews in the ledger; every finish, a replay included, counts as a lesson completed. */
export async function finishLessonRun({
  answerPoints,
  answers,
  identityKey,
  lessonId,
  planSkillIds,
  run,
  deferredStepIds,
  skippedWritingStepIds,
  stepIds,
  tally,
  teachingSkillIds,
  timeZone,
  userId,
}: FinishLessonRunInput) {
  return writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });
    const { completedAt } = lock;

    const currentRun = foundRow(await tx.query.learningEvents.findFirst({ where: { id: run.id } }));

    if (currentRun.endedAt) {
      return unchanged(null);
    }

    const runOrganizationId = await readGoalOrganizationId(tx, currentRun.goalId);

    const isReplay =
      isAskedRedoRun(run) ||
      (await hasFinishedLessonBefore(tx, {
        lessonId,
        organizationId: runOrganizationId,
        runId: run.id,
        userId,
      }));

    const block = await lockRunBlock({ lessonId, run: currentRun, tx, userId });

    const secondTakeSkillId = getSecondTakeSkillId(identityKey);
    const isFirstCompletion = !isReplay;
    const isReview = isReplay || secondTakeSkillId !== null;

    const seconds = await getLessonCompletionSeconds({
      answers,
      block,
      now: completedAt,
      run: currentRun,
      tx,
    });

    const outcome = {
      brainPower:
        answerPoints +
        getOutcomeBonus({ ...EMPTY_OUTCOME, firstLessonCompletion: isFirstCompletion }),
      correctAnswers: tally.correctCount,
      energyDelta: getAnswersEnergyDelta({
        correct: tally.correctCount,
        incorrect: tally.incorrectCount,
      }),
      incorrectAnswers: tally.incorrectCount,
      seconds,
    };

    const { progress } = await creditActivity(tx, {
      lock,
      rows: [{ ...outcome, endedAt: null, id: run.id, kind: isReview ? "review" : "lesson" }],
      timeZone,
      userId,
    });

    await markTeachingBoundary({
      block,
      completedAt,
      isReview,
      secondTakeSkillId,
      teachingSkillIds,
      tx,
      userId,
    });

    await learnLessonWords(tx, { learnedAt: completedAt, stepIds, timeZone, userId });

    await recordSkippedWritingSteps({
      deferredStepIds,
      run: currentRun,
      skippedWritingStepIds,
      tx,
    });

    const changed = await reviewLessonPlanSkills({
      answers,
      planSkillIds,
      reviewedAt: completedAt,
      timeZone,
      transaction: tx,
      userId,
    });

    const { brainPower } = progress;

    const blockDone =
      block !== null &&
      (await completeRunBlock(tx, { block, brainPower, now: completedAt, timeZone, userId }));

    const { certificateCodes, languageGoals, planItemIds, wasTodoIds }: CompletedLessonItems =
      secondTakeSkillId || isOutsidePlanReplay({ block, isReplay, run })
        ? { certificateCodes: [], languageGoals: [], planItemIds: [], wasTodoIds: [] }
        : await completeLessonPlanItems(tx, {
            lessonId,
            now: completedAt,
            runOrganizationId,
            userId,
          });

    if (currentRun.goalId && wasTodoIds.length > 0) {
      await oweLessonFigures({ goalId: currentRun.goalId, tx, userId });
    }

    const finish = await settleLessonStops(tx, {
      now: completedAt,
      planItemIds,
      servedId: block ? readBlockPayload(block).planItemId : null,
      wasTodoIds,
    });

    await recordLessonStoryFacts(tx, {
      block: blockDone ? block : null,
      earned: { brainPower, certificateCodes, mistakesFixed: tally.mistakesFixed, outcome },
      energy: progress.energy,
      finish,
      goalId: block?.session.goalId ?? null,
      planItemIds,
      runId: run.id,
      userId,
    });

    const explanationsFinished = await finishExplanations(tx, {
      lessonId,
      runOrganizationId,
      userId,
    });

    // A finished block settles its onboarding steps with the block; a lesson outside one, here.
    const onboarding = blockDone ? null : await settleOnboardingMissions(tx, { userId });

    const finished = { lessonId, organizationId: runOrganizationId, runId: run.id, userId };

    await settleFinishedLesson(tx, {
      ...finished,
      finishedAt: completedAt,
      isFirstEver: !isReview && (await isFirstAnywhere(tx, finished)),
    });

    return {
      completedBlock: blockDone ? block : null,
      completion: {
        brainPower: outcome.brainPower,
        correctCount: tally.correctCount,
        energyDelta: outcome.energyDelta,
        incorrectCount: tally.incorrectCount,
        isFirstCompletion,
        seconds,
        totalBrainPower: brainPower.after,
      },
      explanationsFinished,
      languageGoals,
      modelChanged: changed,
      onboardingFinished: onboarding?.finished ?? [],
      placementOffer: isJsonObject(currentRun.contentIds)
        ? lessonPlacementOfferSchema.safeParse(currentRun.contentIds.placementOffer).data
        : undefined,
      progress,
    };
  });
}

type FinishedRun = Awaited<ReturnType<typeof finishLessonRun>>;

/** Call once the run's transaction committed, with its result (null when another request closed the run). */
export function announceFinishedRun({
  finished,
  lessonId,
  run,
  userId,
}: {
  finished: FinishedRun;
  lessonId: string;
  run: LearningEvent;
  userId: string;
}): void {
  revalidateCacheTags([
    getUserProgressCacheTag(userId),
    ...(finished?.modelChanged ? [getLearnerModelCacheTag(userId)] : []),
    ...(finished?.explanationsFinished || (finished?.completedBlock && isAskedRedoRun(run))
      ? [getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)]
      : []),
  ]);

  if (!finished) {
    return;
  }

  scheduleLessonCanDos({ goals: finished.languageGoals, lessonId, userId });

  trackLessonCompleted({ completion: finished.completion, lessonId, run });

  if (finished.completedBlock) {
    trackBlockCompleted({
      block: finished.completedBlock,
      seconds: finished.completion.seconds,
      session: finished.completedBlock.session,
    });
  }
}
