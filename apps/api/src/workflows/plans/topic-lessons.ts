import { type CallWait } from "@zoonk/ai/provider-options";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { refreshPathStep } from "../follow-ups/steps/refresh-path-step";
import { getSkillLessonOrderToken, skillLessonOrderWorkflow } from "./skill-lesson-order-workflow";
import { listExamTopicsToOrderStep, listSkillsToOrderStep } from "./steps/topic-lessons-steps";

async function orderTopics({
  skillIds,
  ...input
}: {
  analytics?: ContentAnalytics;
  skillIds: string[];
  wait: CallWait;
}): Promise<boolean> {
  const ordered = await settle(
    "skillLessonOrders",
    skillIds.map(async (skillId) => {
      const runId = await startOnce(
        skillLessonOrderWorkflow,
        [{ ...input, skillId }],
        getSkillLessonOrderToken(skillId),
      );

      return waitForRun(runId, "1s");
    }),
  );

  return ordered.some((result) => result.status === "fulfilled" && result.value);
}

/** The topics a plan started from this exam's page opens on, ordered before anyone starts one. */
export async function orderExamPageTopics(courseId: string): Promise<void> {
  await orderTopics({ skillIds: await listExamTopicsToOrderStep(courseId), wait: "soon" });
}

/**
 * Orders the lessons of the topics these plans take only some of, so each plan takes the ones its
 * topic needs most, and an exam opens each topic with them. Plans that share a topic wait for the
 * one run ordering it, or the others would be laid out in its course's order. A topic whose order
 * fails keeps that order. Whether any run finished.
 */
export async function orderTopicLessons({
  analytics,
  goalIds,
  skillIds,
  wait,
}: {
  analytics?: ContentAnalytics;
  goalIds: string[];
  skillIds?: string[];
  wait: CallWait;
}): Promise<boolean> {
  const waiting = await listSkillsToOrderStep({ goalIds, skillIds });
  return orderTopics({ analytics, skillIds: waiting, wait });
}

/** Lays a plan out again at once when any of its topics just got its order. */
export async function fitPlanTopics({
  goalId,
  ...input
}: {
  analytics?: ContentAnalytics;
  goalId: string;
  wait: CallWait;
}): Promise<void> {
  if (await orderTopicLessons({ ...input, goalIds: [goalId] })) {
    await retryPlanConflicts(refreshPathStep, { goalId });
  }
}

/** Every follow-up that lays a plan out again orders its topics first, so none is cut unread. */
export async function layPlanOut({ goalId, userId }: { goalId: string; userId: string }) {
  await orderTopicLessons({ analytics: { distinctId: userId }, goalIds: [goalId], wait: "soon" });
  return retryPlanConflicts(refreshPathStep, { goalId });
}
