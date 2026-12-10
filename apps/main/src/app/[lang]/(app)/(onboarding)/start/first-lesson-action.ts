"use server";

import {
  type PathOnboardingView,
  getPathOnboarding,
} from "@zoonk/core/view-models/onboarding/get-onboarding";

export async function readFirstLessonAction(
  goalId: string,
): Promise<PathOnboardingView["firstLesson"]> {
  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    throw new Error("Could not read onboarding");
  }

  return result.onboarding.firstLesson;
}
