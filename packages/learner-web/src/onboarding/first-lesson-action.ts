"use server";

import { type LessonOneHeld } from "@zoonk/core/sessions/next-hold-contract";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type OnboardingView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/** Lesson 1 with what comes before it: the cap that holds it, or a required question. */
export async function readFirstLessonAction(
  goalId: Unchecked<string>,
): Promise<Pick<OnboardingView, "firstLesson" | "required"> & { hold: LessonOneHeld | null }> {
  const result = isUuid(goalId) ? await getPathOnboarding({ goalId }) : null;

  if (result?.status !== "ready") {
    throw new Error("Could not read onboarding");
  }

  const { firstLesson, guide, required } = result.onboarding;
  return { firstLesson, hold: guide.lesson.hold, required };
}
