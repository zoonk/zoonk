import { PLAN_REFRESHES_AT_ONCE } from "@zoonk/core/plans/plan-refresh-waves";
import { safeAsync } from "@zoonk/utils/error";
import { inWaves } from "@zoonk/utils/waves";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { orderTopicLessons } from "../plans/topic-lessons";
import {
  listWaitingGoalsStep,
  logReplanFailureStep,
  replanWaitingGoalStep,
} from "./steps/course-outline-steps";

/**
 * A goal that still fails to re-plan leaves the band written, not failed: its plan stays usable on
 * stand-ins until its next refresh.
 */
export async function replanWaitingGoals({
  context,
  goalIds,
  skillIds,
}: {
  context: { analytics?: ContentAnalytics; courseId: string };
  goalIds: string[];
  skillIds: string[];
}): Promise<void> {
  const listed = await listWaitingGoalsStep({ goalIds, skillIds });

  if (listed.length > 0 && skillIds.length > 0) {
    await orderTopicLessons({
      analytics: context.analytics,
      goalIds: listed,
      skillIds,
      wait: "soon",
    });
  }

  const initiating = context.analytics?.goalId;

  const waiting =
    initiating && listed.includes(initiating)
      ? [initiating, ...listed.filter((id) => id !== initiating)]
      : listed;

  const replanned = await inWaves(waiting, PLAN_REFRESHES_AT_ONCE, async (goalId) => ({
    goalId,
    ...(await safeAsync(() => replanWaitingGoalStep(goalId))),
  }));

  const conflicts = replanned.flatMap(({ data, goalId }) => (data?.conflict ? [goalId] : []));

  // Healthy goals are planned before any conflicting one waits out its durable retries.
  const retried = await inWaves(conflicts, PLAN_REFRESHES_AT_ONCE, async (goalId) => ({
    goalId,
    ...(await safeAsync(() => retryPlanConflicts(replanWaitingGoalStep, goalId))),
  }));

  const failures = [...replanned, ...retried].flatMap(({ error, goalId }) =>
    error ? [{ goalId, reason: error }] : [],
  );

  const [first] = failures;

  if (first) {
    await Promise.all([
      logReplanFailureStep({
        courseId: context.courseId,
        error: first.reason instanceof Error ? first.reason.message : String(first.reason),
        goalIds: failures.map(({ goalId }) => goalId),
        skillIds,
      }),
      trackGenerationFailedStep({
        analytics: context.analytics,
        contentKind: "course",
        task: "waiting-goals-replan",
      }),
    ]);
  }
}
