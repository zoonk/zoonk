import "server-only";
import { type Goal, type LearningEvent, type TestOut, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { after } from "next/server";
import { type AnalyticsEvent } from "../../analytics/events";
import { testEventContext, trackTestEvents } from "../../analytics/test-events";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { celebrateProgress } from "../../milestones/celebrate-progress";
import { settleFinishedChapters, toFinishedChapterIds } from "../../mind-maps/finished-chapters";
import { settleAnsweredActivity } from "../../stats/_utils/settle-answered-activity";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { loadSkillConfirmations } from "../_utils/load-skill-claims";
import { getAnswerTimeZone } from "../_utils/owned-goal";
import { testOutKnownPlanItems } from "../_utils/test-out-known-plan-items";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { finishTestOutPlans, pendingTestOutPlans } from "./_utils/finish-test-out-plans";
import { findOwnSitting, readOwnTestOut } from "./_utils/owned-test-out";
import { loadTestOutPlan } from "./_utils/test-out-plan";
import { findTestOutEvent, readTestOutReceipt } from "./_utils/test-out-receipt";
import { loadSittingAnswers, readQuestionRefs } from "./_utils/test-out-view";
import { type TestOutResult } from "./get-test-out";
import { scoreLevelTestOut, scoreTestOut, testOutEventName } from "./test-out-rules";

type Answers = Awaited<ReturnType<typeof loadSittingAnswers>>;

function testEnd({ passed, stopped }: { passed: boolean; stopped: boolean }) {
  if (stopped) {
    return "stopped";
  }

  return passed ? "check_passed" : "check_missed";
}

function finishedEvent({
  answers,
  goal,
  lessonsSkipped,
  passed,
  sitting,
}: {
  answers: Answers;
  goal: Goal;
  lessonsSkipped: number;
  passed: boolean;
  sitting: TestOut;
}): AnalyticsEvent {
  const total = readQuestionRefs(sitting).length;
  const stopped = answers.length < total;

  return {
    name: "Test Finished",
    properties: {
      ...testEventContext(goal, {
        attemptId: sitting.id,
        questions: total,
        test: testOutEventName(sitting.chapterId),
      }),
      answered: answers.length,
      duration_ms: answers.reduce((sum, answer) => sum + answer.durationMs, 0),
      end: testEnd({ passed, stopped }),
      lessons_skipped: lessonsSkipped,
      levels_skipped: sitting.level && passed ? 1 : 0,
      parts_left: 0,
      unknowns: answers.filter(({ answer }) => isJsonObject(answer) && answer.dontKnow === true)
        .length,
    },
  };
}

/** Skips the lessons of every topic its answers confirm, and records the sitting as an activity. */
async function recordFinish({
  answers,
  goal,
  sitting,
  tx,
}: {
  answers: Answers;
  goal: Goal;
  sitting: TestOut;
  tx: TransactionClient;
}) {
  const { id: goalId, userId } = goal;
  const timeZone = getAnswerTimeZone({ goal });
  const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });
  const answeredAt = lock.completedAt;
  const localDate = getDateInTimeZone({ date: answeredAt, timeZone });

  await tx.testOut.update({ data: { finishedAt: answeredAt }, where: { id: sitting.id } });

  if (answers.length === 0) {
    return {
      event: null,
      events: [finishedEvent({ answers, goal, lessonsSkipped: 0, passed: false, sitting })],
      progress: null,
    };
  }

  const results = answers.flatMap(({ isCorrect, item, itemId, skillId }) =>
    item && itemId && skillId
      ? [{ ...item, isCorrect, itemId, listening: item.set?.kind === "audio", localDate, skillId }]
      : [],
  );

  const score = sitting.level
    ? scoreLevelTestOut(results)
    : scoreTestOut({
        results,
        skillIds: [...new Set(readQuestionRefs(sitting).map(({ skillId }) => skillId))],
      });

  const { confirmed: knownSkillIds } = await loadSkillConfirmations({
    goalId,
    skillIds: score.knownSkillIds,
    timeZone,
    tx,
    userId,
  });

  const plan = await loadTestOutPlan(goalId, { goal, tx });

  const { itemIds, sharedItemIds } =
    knownSkillIds.size > 0
      ? await testOutKnownPlanItems(tx, {
          goalId,
          items: plan.items,
          knownSkillIds,
          testedOutAt: answeredAt,
          timeZone,
        })
      : { itemIds: [], sharedItemIds: [] };

  const finished = await settleFinishedChapters(tx, {
    planItemIds: [...itemIds, ...sharedItemIds],
    userId,
  });

  const pendingPlans = await pendingTestOutPlans({ goalId, itemIds, sharedItemIds, timeZone, tx });

  const passed = score.passed && knownSkillIds.size === score.knownSkillIds.length;
  const stopped = answers.length < readQuestionRefs(sitting).length;

  const { event, progress } = await settleAnsweredActivity(tx, {
    answers: answers.map(({ durationMs, isCorrect }) => ({ durationMs, isCorrect })),
    contentIds: {
      ...toFinishedChapterIds(
        finished.find(
          (chapter) =>
            chapter.goalId === goalId &&
            (!sitting.chapterId || chapter.chapterId === sitting.chapterId),
        ) ?? null,
      ),
      ...(sitting.chapterId && { chapterId: sitting.chapterId }),
      ...(sitting.level && { level: sitting.level }),
      lessonsSkipped: String(itemIds.length),
      pendingPlans,
      testOutId: sitting.id,
      testOutPassed: String(passed),
      ...(stopped && { testOutStopped: "true" }),
    },
    goalId,
    lessonKind: "testOut",
    lock,
    timeZone,
    userId,
  });

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId, testOutId: sitting.id }, kind: "settleTestOutPlans" }],
    userId,
  });

  return {
    event,
    events: [finishedEvent({ answers, goal, lessonsSkipped: itemIds.length, passed, sitting })],
    progress,
  };
}

type Input = { goalId: string; testOutId: string };
type Owned = Extract<Awaited<ReturnType<typeof readOwnTestOut>>, { status: "ready" }>;

function recordTestOutFinish(input: Input, { goal, userId }: Owned) {
  return writeLearnerChange({ goalIds: [goal.id], planInputs: true, userId }, async (tx) => {
    const sitting = await findOwnSitting({ ...input, tx, userId });

    if (!sitting || readQuestionRefs(sitting).length === 0) {
      return unchanged(null);
    }

    if (sitting.finishedAt) {
      return unchanged({ event: null, events: [], progress: null, resumed: sitting.id });
    }

    const answers = await loadSittingAnswers({ testOutId: sitting.id, tx, userId });
    return { ...(await recordFinish({ answers, goal, sitting, tx })), resumed: null };
  });
}

function refreshResult(userId: string) {
  revalidateCacheTags([
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  ]);
}

/** There is no learner write left to wait for once the last answer was saved. */
export async function resumeCompletedTestOut(input: Input, owned: Owned): Promise<TestOutResult> {
  const recorded = await recordTestOutFinish(input, owned);

  if (!recorded) {
    return { status: "notFound" };
  }

  const { goal, userId } = owned;

  trackTestEvents(goal, recorded.events);
  after(() => refreshResult(userId));

  if (recorded.progress) {
    await celebrateProgress({ progress: recorded.progress, userId });
  }

  return owned.read();
}

/** Ends the sitting with the answers it has, or returns its already recorded result. */
export async function finishTestOut(input: Input): Promise<TestOutResult> {
  const owned = await readOwnTestOut(input);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
  const recorded = await recordTestOutFinish(input, owned);

  if (!recorded) {
    return { status: "notFound" };
  }

  const event: LearningEvent | null =
    recorded.event ??
    (recorded.resumed
      ? await findTestOutEvent({ goalId: goal.id, testOutId: recorded.resumed, userId })
      : null);

  const settled = event ? await finishTestOutPlans(event) : null;
  const receipt = settled ? await readTestOutReceipt(settled) : null;

  trackTestEvents(goal, recorded.events);

  refreshResult(userId);

  const celebration = recorded.progress
    ? {
        ...(await celebrateProgress({ progress: recorded.progress, userId })),
        finishedChapter: receipt?.finishedChapter ?? null,
      }
    : null;

  return owned.read(celebration);
}
