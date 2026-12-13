import { z } from "zod";
import { onboardingAnswerInputSchema } from "./onboarding-contract";

export { onboardingViewSchema as pathOnboardingViewSchema } from "./onboarding-view-schema";

export const pathOnboardingAnswerInputSchema = z
  .discriminatedUnion("question", onboardingAnswerInputSchema.options)
  .meta({ id: "PathOnboardingAnswerInput" });

export type PathOnboardingAnswerInput = z.infer<typeof pathOnboardingAnswerInputSchema>;
