import { sentOnboardingMissionsSchema } from "@/lib/onboarding-missions/sent-onboarding-missions";
import { pathGoalSchema } from "@zoonk/core/goals/goal-view-schema";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { type z } from "zod";

export const pathOnboardingViewSchema = onboardingViewSchema.extend({
  goal: pathGoalSchema,
}) satisfies z.ZodType<PathOnboardingView>;

/** An answer's reply: the goal's new setup, and the onboarding missions the answer may have finished. */
export const answeredOnboardingSchema = pathOnboardingViewSchema.extend({
  onboardingMissions: sentOnboardingMissionsSchema,
});
