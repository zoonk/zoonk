import { pathGoalSchema } from "@zoonk/core/goals/goal-view-schema";
import { type OnboardingView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { type z } from "zod";
import { sentOnboardingMissionsSchema } from "../onboarding-missions/sent-onboarding-missions";

export const pathOnboardingViewSchema = onboardingViewSchema.extend({
  goal: pathGoalSchema,
}) satisfies z.ZodType<OnboardingView>;

/** An answer's reply: the goal's new setup, and the onboarding missions the answer may have finished. */
export const answeredOnboardingSchema = pathOnboardingViewSchema.extend({
  onboardingMissions: sentOnboardingMissionsSchema,
});
