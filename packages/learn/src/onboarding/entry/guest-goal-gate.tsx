"use client";

import { UserRoundPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SignUpLinks } from "../../_components/subscribe-gate";
import { type OnboardingRoutes } from "../onboarding-actions";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingTitle,
} from "../onboarding-frame";
import { StepIcon } from "../steps/step-parts";

export function GuestGoalGate({ routes }: { routes: OnboardingRoutes }) {
  const t = useExtracted();

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions>
          <SignUpLinks href={routes.signUp} />
        </OnboardingActions>
      }
    >
      <StepIcon>
        <UserRoundPlusIcon />
      </StepIcon>
      <OnboardingHeading>
        <OnboardingTitle>{t("More goals at once come with a free account")}</OnboardingTitle>
        <OnboardingDescription>
          {t({
            description:
              "Creating an account keeps the plan and progress the learner made as a guest.",
            message:
              "Without an account, you can follow one goal. Your plan and progress come with you.",
          })}
        </OnboardingDescription>
      </OnboardingHeading>
    </OnboardingColumn>
  );
}
