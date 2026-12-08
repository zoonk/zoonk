"use client";

import { useExtracted } from "next-intl";
import { OnboardingActions, OnboardingPrimaryButton } from "./onboarding-frame";
import { StepLoading } from "./steps/step-parts";

/**
 * A screen that reads the server opens once the answers before it are saved: about a second. A save
 * that didn't go through says so over "Try again", which sends them again.
 */
export function AnswersWait({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const t = useExtracted();

  return (
    <StepLoading
      bar={
        failed && (
          <OnboardingActions>
            <OnboardingPrimaryButton onClick={onRetry}>{t("Try again")}</OnboardingPrimaryButton>
          </OnboardingActions>
        )
      }
    />
  );
}
