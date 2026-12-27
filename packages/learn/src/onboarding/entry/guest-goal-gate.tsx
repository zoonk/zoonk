"use client";

import { useExtracted } from "next-intl";
import { SignUpLinks } from "../../_components/subscribe-gate";
import { type OnboardingRoutes } from "../onboarding-actions";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingTitle,
} from "../onboarding-frame";
import { NewGoalSlots } from "./new-goal-slots";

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
      <OnboardingHeading>
        <OnboardingTitle>{t("More goals at once come with a free account")}</OnboardingTitle>
      </OnboardingHeading>

      <NewGoalSlots />
    </OnboardingColumn>
  );
}
