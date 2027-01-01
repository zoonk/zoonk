import { getPathOnboarding } from "../onboarding/get-onboarding";

/** A goal's setup as its learner, signed in, reads it. */
export async function readOnboarding(goalId: string) {
  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Onboarding isn't ready: ${result.status}`);
  }

  return result.onboarding;
}
