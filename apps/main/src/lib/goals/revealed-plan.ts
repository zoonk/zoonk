import "server-only";
import { getGoalPlan } from "@zoonk/core/plans/get-goal-plan";
import { getSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { getPlanRevealToday } from "@zoonk/core/view-models/today/get-plan-reveal-today";
import { type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { toSyllabusOutline } from "@zoonk/learn/syllabus/syllabus-section-view";

/** Null when the plan can't be read. */
export async function readRevealedPlan(goalId: string): Promise<RevealedPlan | null> {
  const [plan, today, syllabus] = await Promise.all([
    getGoalPlan(goalId),
    getPlanRevealToday(goalId),
    getSyllabusView({ goalId }),
  ]);

  if (plan.status !== "ready") {
    return null;
  }

  return {
    plan: plan.plan,
    reveal: today.status === "ready" ? today.reveal : null,
    syllabus: syllabus.status === "ready" ? toSyllabusOutline(syllabus.syllabus) : null,
  };
}
