import "server-only";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { getStudyTimeZone } from "@zoonk/learner-web/lib/learner/learner-clock";

/** Null when the plan can't be read. */
export async function readRevealedPlan(goalId: string): Promise<RevealedPlan | null> {
  const [path, next] = await Promise.all([
    getGoalPath(goalId),
    getStudyTimeZone().then((timeZone) => getGoalNext({ goalId, timeZone })),
  ]);

  if (path.status !== "ready") {
    return null;
  }

  const { examDate, examDocument, notice, ready, stages } = path.plan;

  return {
    next: next.status === "ready" ? next.next : null,
    plan: { examDate, examDocument, notice, ready, stages },
  };
}
