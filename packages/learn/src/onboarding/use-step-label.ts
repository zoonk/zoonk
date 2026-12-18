"use client";

import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type PathOnboardingStep } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { useExtracted } from "next-intl";
import { useProfileQuestionTitle } from "../profile-questions/profile-question-copy";

/** A step as the way back to it names it; with no step, the goal its setup started from. */
export function useStepLabel({
  step,
  view,
}: {
  step?: PathOnboardingStep;
  view: PathOnboardingView;
}) {
  const t = useExtracted();
  const profile = useProfileQuestionTitle(step && isProfileQuestion(step) ? step : "work");

  if (!step) {
    return view.goal.displayName;
  }

  if (isProfileQuestion(step)) {
    return profile;
  }

  switch (step) {
    case "purpose":
      return t("What you want from it");
    case "level":
      return view.examSubjects.length > 1 ? t("Subjects you know well") : t("Your level");
    case "contentCountry":
      return t("Country");
    case "reason":
      return t("Why you’re learning it");
    case "examChoice":
      return t("Your exam");
    case "targetDate":
      return t("Date");
    case "role":
      return view.goal.details.purpose === "careerChange"
        ? t("Change careers")
        : t("What do you do at work?");
    case "buddy":
      return t("Choose your buddy");
    case "target":
      return t("Your target");
    case "followUps":
      return view.followUps.at(-1) ?? t("Goal");
    case "plan":
    case "placement":
      return t("Goal");
    default:
      return step satisfies never;
  }
}
