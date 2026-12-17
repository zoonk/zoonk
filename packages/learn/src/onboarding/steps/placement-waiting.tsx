"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { StatusRegion } from "../../_components/status-region";
import { type PollStatus } from "../../_utils/use-poll";
import { usePressGuard } from "../../_utils/use-press-guard";
import { type GenerationKind, getGenerationSeconds } from "../../generation/generation-kinds";
import { type GenerationRun } from "../../generation/generation-run";
import { GenerationSteps } from "../../generation/generation-steps";
import { GenerationWait, useGenerationProgress } from "../../generation/generation-wait";
import { WaitLessons } from "../../wait/wait-lessons";
import { ReadyStrip, StoppedStrip, WaitStrip, useMinutesLeft } from "../../wait/wait-strip";
import { useOnboardingWait } from "../onboarding-clock";
import {
  OnboardingActions,
  OnboardingActionsNote,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { getRunStartedAt } from "./setup-wait";
import { WAITING_RUN, getWaitRun } from "./wait-run";

type PlacementWaitKind = Extract<GenerationKind, "placement" | "placementQuestions">;

const FAILED_RUN: GenerationRun = { failure: "generation", status: "failed", steps: {} };

type WaitLeave = { label: string; note: string | null };

/** The way on from a wait, there from the start: the test stays open and is taken later. */
export function useWaitLeave(onboarding: boolean): WaitLeave {
  const t = useExtracted();

  return onboarding
    ? { label: t("Skip"), note: t("You can take the test later, from your plan.") }
    : { label: t("Not now"), note: null };
}

type TestWait = { arrives: boolean; kind: PlacementWaitKind; ready: boolean; run: GenerationRun };

function TestStrip({ arrives, kind, ready, run }: TestWait) {
  const t = useExtracted();
  const since = useMountTime().getTime();
  const value = useGenerationProgress({ kind, run, since });
  const seconds = getGenerationSeconds(kind);
  const endsAt = (getRunStartedAt(run) ?? since) + seconds * MS_PER_SECOND;
  const minutes = useMinutesLeft({ endsAt, seconds, value });

  if (ready) {
    return <ReadyStrip arrives={arrives} title={t("Your test is ready")} />;
  }

  if (run.status === "failed") {
    return <StoppedStrip failure={run.failure ?? "generation"} retry={run.retry} />;
  }

  return (
    <WaitStrip
      label={t("Getting your test ready")}
      minutes={minutes}
      steps={<GenerationSteps kind={kind} run={run} />}
      value={value}
    />
  );
}

function TestProgress(wait: TestWait) {
  const t = useExtracted();
  const since = useMountTime().getTime();
  const { kind, ready, run } = wait;

  return (
    <>
      <OnboardingHeading>
        <OnboardingTitle>
          {ready ? t("Your test is ready") : t("Getting your test ready")}
        </OnboardingTitle>
      </OnboardingHeading>
      {!ready &&
        (run.status === "failed" ? (
          <TestStrip {...wait} />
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
  /** What leaving the wait is called, and the line beside it. */
  skip: WaitLeave;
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
    arrives: !readyOnOpen,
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
          <OnboardingActions
            failed={skipFailed}
            note={
              !questionsReady &&
              skip.note && <OnboardingActionsNote>{skip.note}</OnboardingActionsNote>
            }
          >
            {questionsReady ? (
              <OnboardingPrimaryButton onClick={onQuestions}>
                {t({
                  description: "[start-button] Button that starts a learning activity.",
                  message: "Start",
                })}
              </OnboardingPrimaryButton>
            ) : (
              <OnboardingSecondaryButton busy={skipping} onClick={onSkip}>
                {skip.label}
              </OnboardingSecondaryButton>
            )}
          </OnboardingActions>
        </div>
      }
    >
      <StatusRegion className="sr-only">
        {questionsReady && !readyOnOpen && t("Your test is ready")}
      </StatusRegion>
      <WaitLessons strip={<TestStrip {...wait} />}>
        <TestProgress {...wait} />
      </WaitLessons>
    </OnboardingColumn>
  );
}
