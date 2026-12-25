import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { sentOnboardingMissionsSchema } from "../onboarding-missions/sent-onboarding-missions";

/** An answer's reply: the goal's new setup, and the onboarding missions the answer may have finished. */
export const answeredOnboardingSchema = onboardingViewSchema.extend({
  onboardingMissions: sentOnboardingMissionsSchema,
});
