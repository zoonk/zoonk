import { getGoalSetupHref } from "@/lib/goals/goal-start-hrefs";
import { getGoalLessonHref } from "@/lib/lessons/lesson-origin";
import { type GoalOpens } from "@zoonk/learn/onboarding/onboarding-actions";

/** Every setup question still left, in the address so a refresh keeps it. */
export const TAILOR_PARAM = "tailor";

/** The goal's overview, shown once after the questions it can't be planned without. */
export const OVERVIEW_PARAM = "overview";

/** See plan counts the plan seen before it opens, so the plan's reveal still shows once. */
export const REVEAL_PARAM = "reveal";

export function getRevealHref(goalId: string) {
  return `${getGoalSetupHref(goalId)}?${REVEAL_PARAM}=true` as const;
}

export function getTailorHref(goalId: string) {
  return `${getGoalSetupHref(goalId)}?${TAILOR_PARAM}=true` as const;
}

export function getGoalOpensHref({ goalId, opens }: { goalId: string; opens: GoalOpens }) {
  switch (opens.kind) {
    case "lesson":
      return getGoalLessonHref({ lessonId: opens.lessonId, place: { goalId } });
    case "tailor":
      return getTailorHref(goalId);
    case "setup":
      return getGoalSetupHref(goalId);
    case "overview":
      return `${getGoalSetupHref(goalId)}?${OVERVIEW_PARAM}=true` as const;
    default:
      return opens satisfies never;
  }
}
