import { z } from "zod";
import { pathGoalSchema } from "../../goals/goal-view-schema";
import { onboardingAnswerInputSchema } from "./onboarding-contract";
import { onboardingViewSchema } from "./onboarding-view-schema";
import { type scheduleAnswerSchema } from "./schedule-answer-schema";

const [countryAnswer, ...otherAnswers] = onboardingAnswerInputSchema.options;
type PathAnswerOption = Exclude<(typeof otherAnswers)[number], typeof scheduleAnswerSchema>;

const answerOptions = otherAnswers.filter(
  (option): option is PathAnswerOption => option.shape.question.value !== "schedule",
);

export const pathOnboardingAnswerInputSchema = z
  .discriminatedUnion("question", [countryAnswer, ...answerOptions])
  .meta({ id: "PathOnboardingAnswerInput" });

const pathStepSchema = onboardingViewSchema.shape.steps.element
  .exclude(["schedule"])
  .meta({ id: "PathOnboardingStep" });

export const pathOnboardingViewSchema = onboardingViewSchema
  .omit({ recommendedMinutes: true, startsOnRecommended: true, timeChoices: true })
  .extend({
    decidesWhatFollows: z.array(pathStepSchema),
    goal: pathGoalSchema,
    steps: z.array(pathStepSchema),
  })
  .meta({ id: "PathOnboarding" });

export type PathOnboardingAnswerInput = z.infer<typeof pathOnboardingAnswerInputSchema>;
