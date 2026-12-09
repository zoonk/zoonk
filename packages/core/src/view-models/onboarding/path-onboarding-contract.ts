import { z } from "zod";
import { onboardingAnswerInputSchema } from "./onboarding-contract";
import { onboardingViewSchema } from "./onboarding-view-schema";

export const pathOnboardingAnswerInputSchema = z
  .discriminatedUnion("question", onboardingAnswerInputSchema.options)
  .meta({ id: "PathOnboardingAnswerInput" });

export const pathOnboardingViewSchema = onboardingViewSchema;
export type PathOnboardingAnswerInput = z.infer<typeof pathOnboardingAnswerInputSchema>;
