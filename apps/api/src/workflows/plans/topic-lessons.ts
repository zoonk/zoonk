import { type CallWait } from "@zoonk/ai/provider-options";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { settle } from "../_shared/workflow-report";
import { refreshPathStep } from "../follow-ups/steps/refresh-path-step";
import { listSkillsToOrderStep, orderSkillLessonsStep } from "./steps/topic-lessons-steps";

/**
 * Orders the lessons of the topics whose courses hold more than these plans ask for, so each plan
 * takes the ones its topic needs most. Once per shared topic: every later plan reads the same order.
 * A topic whose order fails keeps its course's. Whether any was ordered.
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
  const { workflowRunId } = getWorkflowMetadata();
  const waiting = await listSkillsToOrderStep({ goalIds, skillIds });

  const ordered = await settle(
    "skillLessonOrders",
    waiting.map((skillId) => orderSkillLessonsStep({ analytics, skillId, wait, workflowRunId })),
  );

  return ordered.some((result) => result.status === "fulfilled");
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
