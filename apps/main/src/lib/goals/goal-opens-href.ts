import {
  getGoalLessonHref,
  getGoalSetupHref,
  getSampleLessonHref,
} from "@/lib/public/public-hrefs";
import { type GoalOpens } from "@zoonk/learn/onboarding/onboarding-actions";

/** Every setup question still left, in the address so a refresh keeps it. */
export const TAILOR_PARAM = "tailor";

export function getTailorHref(goalId: string) {
  return `${getGoalSetupHref(goalId)}?${TAILOR_PARAM}=true` as const;
}

export function getGoalOpensHref({ goalId, opens }: { goalId: string; opens: GoalOpens }) {
  switch (opens.kind) {
    case "lesson":
      return getGoalLessonHref({ lessonId: opens.lessonId, place: { goalId } });
    case "sample":
      return getSampleLessonHref({ lessonId: opens.lessonId, origin: { goalId } });
    case "tailor":
      return getTailorHref(goalId);
    case "wait":
      return getGoalSetupHref(goalId);
    default:
      return opens satisfies never;
  }
}
