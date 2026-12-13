import { pathGoalSchema } from "@zoonk/core/goals/goal-view-schema";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { type z } from "zod";

export const pathOnboardingViewSchema = onboardingViewSchema.extend({
  goal: pathGoalSchema,
}) satisfies z.ZodType<PathOnboardingView>;
