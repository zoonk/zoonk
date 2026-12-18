"use server";

import {
  type PathOnboardingView,
  getPathOnboarding,
} from "@zoonk/core/view-models/onboarding/get-onboarding";

/** Lesson 1 with the setup decision that gates it: a required question comes before it. */
export async function readFirstLessonAction(
  goalId: string,
): Promise<Pick<PathOnboardingView, "firstLesson" | "required">> {
  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    throw new Error("Could not read onboarding");
  }

  const { firstLesson, required } = result.onboarding;
  return { firstLesson, required };
}
