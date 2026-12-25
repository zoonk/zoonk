"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { StatusRegion } from "../../_components/status-region";
import { type PollStatus } from "../../_utils/use-poll";
import { usePressGuard } from "../../_utils/use-press-guard";
import { type GenerationKind } from "../../generation/generation-kinds";
import { type GenerationRun } from "../../generation/generation-run";
import { GenerationWait } from "../../generation/generation-wait";
import { PlayLessonNowButton } from "../../ready-lessons/ready-lessons-sheet";
import { StoppedStrip } from "../../wait/wait-strip";
import { useOnboardingWait } from "../onboarding-clock";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { WAITING_RUN, getWaitRun } from "./wait-run";

type PlacementWaitKind = Extract<GenerationKind, "placement" | "placementQuestions">;

const FAILED_RUN: GenerationRun = { failure: "generation", status: "failed", steps: {} };

/** The way on from a wait, there from the start: the test stays open and is taken later. */
export function useWaitLeave(onboarding: boolean): string {
  const t = useExtracted();
  return onboarding ? t("Skip") : t("Not now");
}

type TestWait = { kind: PlacementWaitKind; ready: boolean; run: GenerationRun };

function TestProgress({ kind, ready, run }: TestWait) {
  const t = useExtracted();
  const since = useMountTime().getTime();

  return (
    <>
      <OnboardingHeading>
        <OnboardingTitle>
          {ready ? t("Your test is ready") : t("Getting your test ready")}
        </OnboardingTitle>
      </OnboardingHeading>
      {!ready &&
        (run.status === "failed" ? (
          <StoppedStrip failure={run.failure ?? "generation"} retry={run.retry} />
        ) : (
          <GenerationWait kind={kind} run={run} since={since} />
        ))}
    </>
  );
}

export function PlacementWaiting({
  buildFailed,
  existingPlan = false,
  onQuestions,
  onSkip,
  poll,
  questionsReady,
  retry,
  run,
  skip,
  skipFailed = false,
  skipping,
}: {
  buildFailed: boolean;
  existingPlan?: boolean;
  onQuestions: () => void;
  onSkip: () => void;
  poll: { restart: () => void; status: PollStatus };
  questionsReady: boolean;
  /** The test couldn't start, or its questions couldn't be written: the wait offers "Try again". */
  retry?: () => void;
  run: GenerationRun | null;
  /** What leaving the wait is called. */
  skip: string;
  /** Leaving didn't save: said beside the control, which stays the retry. */
  skipFailed?: boolean;
  skipping: boolean;
}) {
  const t = useExtracted();
  const readyOnOpen = useFirstValue(questionsReady);
  const pressGuard = usePressGuard(String(questionsReady), { arrives: true });
  useOnboardingWait("placementWait", !questionsReady);

  const openAtOnce = useEffectEvent(onQuestions);

  useEffect(() => {
    if (readyOnOpen) {
      openAtOnce();
    }
  }, [readyOnOpen]);

  const wait: TestWait = {
    kind: existingPlan ? "placementQuestions" : "placement",
    ready: questionsReady,
    run: getWaitRun({
      poll,
      run: (retry && { ...FAILED_RUN, retry }) ?? run ?? (buildFailed ? FAILED_RUN : WAITING_RUN),
    }),
  };

  return (
    <OnboardingColumn
      bar={
        <div className="contents" {...pressGuard}>
          <OnboardingActions failed={skipFailed}>
            {questionsReady ? (
              <OnboardingPrimaryButton onClick={onQuestions}>
                {t({
                  description: "[start-button] Button that starts a learning activity.",
                  message: "Start",
                })}
              </OnboardingPrimaryButton>
            ) : (
              <>
                <OnboardingSecondaryButton busy={skipping} onClick={onSkip}>
                  {skip}
                </OnboardingSecondaryButton>
                <PlayLessonNowButton />
              </>
            )}
          </OnboardingActions>
        </div>
      }
    >
      <StatusRegion className="sr-only">
        {questionsReady && !readyOnOpen && t("Your test is ready")}
      </StatusRegion>
      <TestProgress {...wait} />
    </OnboardingColumn>
  );
}
