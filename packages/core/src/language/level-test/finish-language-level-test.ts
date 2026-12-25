import { type LanguageSkill, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import "server-only";
import { testEventContext, trackTestEvents } from "../../analytics/test-events";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { owePlanStartLessons } from "../../follow-ups/owe-goal-lessons";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { settleLearnerOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { withOnboardingMissions } from "../../onboarding-missions/with-onboarding-missions";
import { levelTestReceipt } from "../../plans/_utils/test-out-receipt";
import { withPlanRetry } from "../../plans/plan-conflict";
import { recordTestOutChange } from "../../plans/record-test-out-change";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { refreshTestedOutPlan } from "../../plans/refresh-tested-out-plan";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { readGoalDetails } from "../_utils/language-goal";
import { getLevelTestEnd } from "./_utils/level-test-end";
import { skipConfirmedLanguageLessons } from "./_utils/level-test-placement";
import {
  getLevelTestPlanning,
  saveLevelTestSkillLevels,
  withLevelTestPlanning,
} from "./_utils/level-test-planning";
import { withLevelTestChange } from "./_utils/level-test-result-change";
import {
  canWriteLevelTest,
  levelTestDetailsWithProgress,
  loadLevelTestContext,
  readLevelTestProgress,
} from "./_utils/level-test-state";
import { recordLevelTestActivity } from "./_utils/record-level-test-activity";
import {
  LANGUAGE_LEVEL_TEST_OFFER,
  type LevelTestBank,
  type LevelTestProgress,
  type LevelTestResult,
} from "./level-test-contract";
import {
  getBand,
  getLevelTestConfirmation,
  getLevelTestRanges,
  listLevelTestLevels,
} from "./level-test-rules";
import { readLevelTestAttempts } from "./read-level-test-summary";

export type FinishLanguageLevelTestResult =
  | {
      levels: { label: string; score: number; skill: LanguageSkill }[];
      result?: LevelTestResult & { changeId: string | null };
      status: "ready";
    }
  | { status: "notFound" | "notLanguage" | "notReady" | "unauthorized" };

async function recordLevelTestResult({
  bank,
  current,
  currentProgress,
  timeZone,
  transaction,
}: {
  bank: LevelTestBank;
  current: Parameters<typeof levelTestDetailsWithProgress>[0] & {
    id: string;
    language: string;
    targetLanguage: string;
    userId: string;
  };
  currentProgress: LevelTestProgress;
  timeZone: string;
  transaction: TransactionClient;
}) {
  const { id: goalId, userId } = current;
  const now = new Date();
  const input = { bank, progress: currentProgress, start: currentProgress.start };
  const { shortLevels, through } = getLevelTestConfirmation(input);
  const lock = await getCompletionEnergyContext({ timeZone, transaction, userId });
  const itemIds = await skipConfirmedLanguageLessons({ goalId, now, through, tx: transaction });
  const { usedConfirmations } = readLevelTestAttempts(current);

  const outcome = {
    attemptId: currentProgress.attemptId ?? null,
    end: getLevelTestEnd(input),
    finishedAt: now.toISOString(),
    lessonsSkipped: itemIds.length,
    levelsSkipped: through && itemIds.length > 0 ? CEFR_LEVELS.slice(0, getBand(through) + 1) : [],
    ranges: getLevelTestRanges(input),
  };

  const planning = getLevelTestPlanning({
    input,
    level: readGoalDetails(current).level,
    skipped: outcome.levelsSkipped.at(-1),
  });

  const { planningStart, scores, startingSkill } = planning;

  const result = {
    ...outcome,
    ...(planningStart !== null && { startLevel: CEFR_LEVELS[planningStart] }),
    ...(startingSkill && { startingSkill }),
  };

  const saved = { ...currentProgress, counted: currentProgress.answers.length, result, scores };

  const details = levelTestDetailsWithProgress(current, saved);

  const answeredIds = new Set(
    currentProgress.answers.filter(({ skipped }) => !skipped).map(({ id }) => id),
  );

  const checksUsed = (bank.confirmations ?? []).filter(({ id }) => answeredIds.has(id));
  const levelsToRefill = new Set([...shortLevels, ...checksUsed.map(({ level }) => level)]);

  await recordLevelTestActivity({
    bank,
    goalId,
    lock,
    progress: currentProgress,
    timeZone,
    transaction,
    userId,
  });

  foundRow(
    await transaction
      .update(tables.goals)
      .set({
        details: withLevelTestPlanning(
          {
            ...details,
            levelTest: {
              ...details.levelTest,
              lastResult: result,
              usedConfirmations: [...usedConfirmations, ...checksUsed.map(({ id }) => id)],
            },
          },
          planning,
        ),
      })
      .where(eq(tables.goals.id, goalId))
      .returning({ id: tables.goals.id }),
  );

  await saveLevelTestSkillLevels(transaction, {
    language: current.targetLanguage,
    planning,
    userId,
  });

  if (levelsToRefill.size > 0 && bank.confirmations) {
    await oweFollowUps({
      db: transaction,
      followUps: [...levelsToRefill].map((level) => ({
        input: {
          goalId,
          level,
          pair: { language: current.language, targetLanguage: current.targetLanguage },
        },
        kind: "replenishLevelTestChecks",
      })),
      userId,
    });
  }

  await owePlanStartLessons({ db: transaction, goalId, userId });

  await recordTestOutChange({
    goalId,
    itemIds,
    now,
    receipt: levelTestReceipt(result.attemptId),
    timeZone,
    tx: transaction,
    userId,
  });

  return saved;
}

export function finishLanguageLevelTest(goalId: string, attemptId?: string) {
  return withOnboardingMissions({
    done: ["ready"],
    goalId,
    write: () => finishOwnLevelTest(goalId, attemptId),
  });
}

async function finishOwnLevelTest(
  goalId: string,
  attemptId?: string,
): Promise<FinishLanguageLevelTestResult> {
  const context = await loadLevelTestContext(goalId, attemptId);

  if (context.status !== "ready") {
    return context;
  }

  const { bank, owned } = context;

  if (!bank) {
    return { status: "notReady" };
  }

  const { goal, userId } = owned;
  const timeZone = getAnswerTimeZone({ goal });

  const finished = await writeLearnerChange({ planInputs: true, userId }, async (transaction) => {
    const current = foundRow(
      await transaction.query.goals.findFirst({ where: { id: goalId, userId } }),
    );

    const progress = readLevelTestProgress(current, attemptId);

    if (!progress) {
      return unchanged(null);
    }

    if (progress.result || progress.placement || !canWriteLevelTest(current, progress)) {
      return unchanged({ newResult: false, progress });
    }

    return {
      newResult: true,
      progress: await recordLevelTestResult({
        bank,
        current: { ...current, targetLanguage: goal.targetLanguage },
        currentProgress: progress,
        timeZone,
        transaction,
      }),
    };
  });

  await settleLearnerOnboardingMissions({ userId });

  if (!finished) {
    return { status: "notFound" };
  }

  const { newResult, progress } = finished;

  if (newResult) {
    revalidateCacheTags([
      getGoalsCacheTag(userId),
      getLearnerModelCacheTag(userId),
      getUserProgressCacheTag(userId),
    ]);

    const { result } = progress;

    if (result?.end) {
      const answers = progress.answers.filter((answer) => !answer.skipped && !answer.audioDeferred);

      trackTestEvents(goal, [
        {
          name: "Test Finished",
          properties: {
            ...testEventContext(goal, {
              attemptId: result.attemptId,
              questions: LANGUAGE_LEVEL_TEST_OFFER.total,
              test: "language",
            }),
            answered: answers.length,
            duration_ms: answers.reduce((total, answer) => total + answer.durationMs, 0),
            end: result.end,
            lessons_skipped: result.lessonsSkipped,
            levels_skipped: result.levelsSkipped.length,
            parts_left: 0,
            unknowns: answers.filter((answer) => answer.correct === null).length,
          },
        },
      ]);
    }
  }

  const { result } = progress;

  if (result && Object.keys(result.ranges).length > 0) {
    if (result.lessonsSkipped > 0) {
      await refreshTestedOutPlan({ goalId, userId });
    } else {
      const now = new Date();

      await withPlanRetry(() =>
        refreshGoalPath({ goalId, keepsOpenUndo: true, now, onConflict: "throw" }),
      );
    }
  }

  return {
    levels: listLevelTestLevels(progress.scores ?? {}),
    ...(result && { result: await withLevelTestChange(goalId, result) }),
    status: "ready",
  };
}
