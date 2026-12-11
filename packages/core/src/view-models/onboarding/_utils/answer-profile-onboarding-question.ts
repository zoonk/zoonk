import { type GoalKind } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { trackOnboardingProgress } from "../../../analytics/track-onboarding-progress";
import { settleExamBackgroundPlacement } from "../../../learner/placement/background-placement";
import { answerProfileQuestion } from "../../../profile/questions/answer-profile-question";
import { profileAnswerInputSchema } from "../../../profile/questions/profile-question-contract";
import { PROFILE_QUESTIONS } from "../../../profile/questions/profile-question-rules";
import { skipProfileQuestions } from "../../../profile/questions/skip-profile-questions";
import { type OnboardingAnswerResult } from "../answer-onboarding-question";
import { type OnboardingAnswerInput } from "../onboarding-contract";

type ProfileOnboardingInput = Extract<
  OnboardingAnswerInput,
  { answer: unknown } | { question: "skipProfile" }
>;

export async function answerProfileOnboardingQuestion({
  goalId,
  goalKind,
  input,
  locale,
}: {
  goalId: string;
  goalKind: GoalKind;
  input: ProfileOnboardingInput;
  locale: SupportedLocale;
}): Promise<OnboardingAnswerResult> {
  if (input.question === "skipProfile") {
    const result = await skipProfileQuestions({
      forever: input.forever,
      goalId,
      locale,
      questions: [...PROFILE_QUESTIONS],
    });

    if (result.status !== "saved") {
      return result;
    }

    if (goalKind === "exam") {
      await settleExamBackgroundPlacement(goalId);
    }

    return { movedTo: null, status: "saved" };
  }

  const result =
    input.answer === null
      ? await skipProfileQuestions({ goalId, locale, questions: [input.question] })
      : await answerProfileQuestion({
          input: profileAnswerInputSchema.parse(input),
          locale,
          onboardingGoalId: goalId,
        });

  if (result.status === "saved" && "changed" in result && result.changed) {
    trackOnboardingProgress({
      at: Date.now(),
      goalId,
      question: input.question,
      stage: "question_answered",
    });
  }

  if (result.status !== "saved") {
    return result;
  }

  if (goalKind === "exam") {
    await settleExamBackgroundPlacement(goalId);
  }

  return { movedTo: null, status: "saved" };
}
