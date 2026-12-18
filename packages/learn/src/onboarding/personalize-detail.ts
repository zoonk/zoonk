"use client";

import { type OnboardingGuide } from "@zoonk/core/view-models/onboarding/onboarding-guide-contract";
import { useExtracted } from "next-intl";

/** How much Personalize asks: the plan's own questions and a language's level test, never About you's. */
export function usePersonalizeDetail(): (
  left: Pick<OnboardingGuide, "planQuestions" | "testMinutes">,
) => string {
  const t = useExtracted();

  return ({ planQuestions, testMinutes }) => {
    if (testMinutes !== null && planQuestions > 0) {
      return t(
        "{count, plural, one {# question and a short test} other {# questions and a short test}} · Optional",
        { count: planQuestions },
      );
    }

    if (testMinutes !== null) {
      return t("A short test · Optional");
    }

    return planQuestions > 0
      ? t("{count, plural, one {# question} other {# questions}} · Optional", {
          count: planQuestions,
        })
      : t("About you · Optional");
  };
}
