"use client";

import { useExtracted } from "next-intl";
import { AnswersSaveError, ChangeSaveError } from "../_components/save-error";
import { type FlowState, isWaitingForAnswers } from "./_utils/answered-step";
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

/** Nothing when nothing failed, so the bar keeps no room for it. A gate's own bar holds Try again. */
export function getStepFailure({ onRetry, state }: { onRetry: () => void; state: FlowState }) {
  const { failed, failures, refused } = state.queue;

  if (failed) {
    return (
      <AnswersSaveError
        failures={failures}
        onRetry={isWaitingForAnswers(state) ? undefined : onRetry}
      />
    );
  }

  return refused?.step === state.current ? <ChangeSaveError /> : null;
}
