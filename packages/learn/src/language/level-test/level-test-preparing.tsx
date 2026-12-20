"use client";

import { useExtracted } from "next-intl";
import { type GenerationRun } from "../../generation/generation-run";
import { GenerationWait } from "../../generation/generation-wait";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../../onboarding/onboarding-frame";
import { PlayLessonNowButton } from "../../ready-lessons/ready-lessons-sheet";

export function LevelTestPreparing({
  leave,
  onSkip,
  run,
  skipping,
}: {
  /** What leaving the wait is called. */
  leave: string;
  onSkip: () => void;
  run: GenerationRun;
  skipping: boolean;
}) {
  const t = useExtracted();

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions>
          <OnboardingSecondaryButton busy={skipping} onClick={onSkip}>
            {leave}
          </OnboardingSecondaryButton>
          <PlayLessonNowButton />
        </OnboardingActions>
      }
    >
      <GenerationWait kind="levelTestBank" run={run}>
        <OnboardingHeading>
          <OnboardingTitle>{t("Getting your test ready")}</OnboardingTitle>
        </OnboardingHeading>
      </GenerationWait>
    </OnboardingColumn>
  );
}
