import "server-only";
import { type LearningEvent, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";
import { finishExplanations } from "../../goals/_utils/finish-explanations";
import { loadSkillSurvivors } from "../../learner/_utils/update-learner-skill";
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
import { type BlockPayload, readBlockPayload } from "../../sessions/block-payload";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { creditActivity } from "../../stats/credit-activity";
import { type FinishFacts, settleFinishedStop } from "../../stops/_utils/finish-facts";
import { type LessonRunTally } from "../lesson-run";
import { scoreLibraryLesson } from "../lesson-score";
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

type RunBlock = NonNullable<Awaited<ReturnType<typeof lockRunBlock>>>;

/** A lesson served another way teaches only the stuck skill it was chosen for. */
function getTaughtSkillIds({
  payload,
  secondTakeSkillId,
  teachingSkillIds,
}: {
  payload: BlockPayload | null;
  secondTakeSkillId: string | null;
  teachingSkillIds: readonly string[];
}): readonly string[] {
  if (secondTakeSkillId) {
    return [secondTakeSkillId];
  }

  return payload?.returning === "anotherWay" ? payload.skillIds : teachingSkillIds;
}

/** Replays, second takes and lessons Today brings back move the evidence cutoff; another first finish sets only a missing one. */
async function markTeachingBoundary({
  block,
  completedAt,
  isReview,
  secondTakeSkillId,
  teachingSkillIds,
  tx,
  userId,
}: {
  block: RunBlock | null;
  completedAt: Date;
  isReview: boolean;
  secondTakeSkillId: string | null;
  teachingSkillIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}) {
  const payload = block ? readBlockPayload(block) : null;
  const refresh = isReview || Boolean(payload?.returning);
  const skillIds = getTaughtSkillIds({ payload, secondTakeSkillId, teachingSkillIds });

  if (skillIds.length === 0) {
    return;
  }

  const survivor = await loadSkillSurvivors(skillIds, tx);
  const skills = [...new Set(skillIds.map((skillId) => survivor(skillId)))];

  await tx.learnerSkill.createMany({
    data: skills.map((skillId) => ({ helpedAt: completedAt, skillId, userId })),
    skipDuplicates: true,
  });

  await tx.learnerSkill.updateMany({
    data: { helpedAt: completedAt },
    where: {
      OR: [{ helpedAt: null }, ...(refresh ? [{ helpedAt: { lt: completedAt } }] : [])],
      skillId: { in: skills },
      userId,
    },
  });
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
  tally,
  teachingSkillIds,
  timeZone,
  userId,
}: FinishLessonRunInput) {
  return writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });
    const { completedAt } = lock;

    const isReplay =
      isAskedRedoRun(run) ||
      (await hasFinishedLessonBefore(tx, { lessonId, runId: run.id, userId }));

    const currentRun = await tx.learningEvent.findUniqueOrThrow({ where: { id: run.id } });

    if (currentRun.endedAt) {
      return unchanged(null);
    }

    const runOrganizationId = await readGoalOrganizationId(tx, currentRun.goalId);
    const block = await lockRunBlock({ lessonId, run: currentRun, tx, userId });

    const secondTakeSkillId = getSecondTakeSkillId(identityKey);
    const isFirstCompletion = !isReplay;
    const isReview = isReplay || secondTakeSkillId !== null;

    const score = scoreLibraryLesson({ ...tally, answerPoints, isFirstCompletion });

    const seconds = await getLessonCompletionSeconds({
      answers,
      block,
      now: completedAt,
      run: currentRun,
      tx,
    });

    const outcome = {
      brainPower: score.brainPower,
      correctAnswers: tally.correctCount,
      energyDelta: score.energyDelta,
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

    return {
      completedBlock: blockDone ? block : null,
      completion: {
        ...score,
        correctCount: tally.correctCount,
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
