import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { onboardingAnswerInputSchema } from "./onboarding-contract";

export { onboardingViewSchema as pathOnboardingViewSchema } from "./onboarding-view-schema";

export const pathOnboardingAnswerInputSchema = z
  .discriminatedUnion("question", onboardingAnswerInputSchema.options)
  .meta({ id: "PathOnboardingAnswerInput" });

export type PathOnboardingAnswerInput = z.infer<typeof pathOnboardingAnswerInputSchema>;

export const releaseConfirmedSetupInputSchema = z
  .object({ goalIds: z.array(uuidSchema()).min(1) })
  .meta({ id: "ReleaseConfirmedSetupInput" });
