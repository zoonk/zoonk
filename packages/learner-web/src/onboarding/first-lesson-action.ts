"use server";

import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type OnboardingView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/** Lesson 1 with the setup decision that gates it: a required question comes before it. */
export async function readFirstLessonAction(
  goalId: Unchecked<string>,
): Promise<Pick<OnboardingView, "firstLesson" | "required">> {
  const result = isUuid(goalId) ? await getPathOnboarding({ goalId }) : null;

  if (result?.status !== "ready") {
    throw new Error("Could not read onboarding");
  }

  const { firstLesson, required } = result.onboarding;
  return { firstLesson, required };
}
