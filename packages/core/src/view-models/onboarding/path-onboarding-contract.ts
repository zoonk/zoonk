import { type z } from "zod";
import { onboardingAnswerInputSchema } from "./onboarding-contract";
import { onboardingViewSchema } from "./onboarding-view-schema";

export const pathOnboardingAnswerInputSchema = onboardingAnswerInputSchema.meta({
  id: "PathOnboardingAnswerInput",
});
export const pathOnboardingViewSchema = onboardingViewSchema.meta({ id: "PathOnboarding" });
export type PathOnboardingAnswerInput = z.infer<typeof pathOnboardingAnswerInputSchema>;
