"use client";

import { type FocusTestLengthOffer } from "@zoonk/core/learner/placement/focus-test-contract";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GenerationRun } from "../generation/generation-run";
import { type PlacementAnswer, type PlacementOutcome } from "../onboarding/onboarding-actions";
import { OnboardingTask } from "../onboarding/onboarding-frame";
import { PlacementQuestionScreen } from "../onboarding/steps/placement-question";
import { PlacementUnavailable } from "../onboarding/steps/placement-screens";
import { PlacementWaiting, useWaitLeave } from "../onboarding/steps/placement-waiting";
import { StepLoadFailed, StepLoading } from "../onboarding/steps/step-parts";
import {
  type TestRowId,
  useFirstQuestionShown,
  useTestAnalytics,
} from "../placement-test/use-test-analytics";
import { type FocusSubmission, useSubmission } from "./focus-submission";
import { type FocusTestActions } from "./focus-test-actions";
import { type QuestionPhase } from "./focus-test-phase";
import { type FocusTestPlanActions } from "./focus-test-proposal";
import { FocusTestCheckpoint, type FocusTestHost } from "./focus-test-result";
import { FocusTestEnded, FocusTestInvitation } from "./focus-test-screens";
import { useFocusTest } from "./use-focus-test";
import { useSeeResultLabel } from "./use-focus-test-texts";

function toTestRow(offer: FocusTestLengthOffer | undefined): TestRowId {
  return offer?.length === "wholeCourse" ? "whole_course" : "quick";
}

function FocusTestQuestion({
  onAnswer,
  onClose,
  onStop,
  pending,
  phase,
  subject,
}: {
  onAnswer: (answer: PlacementAnswer, durationMs: number) => void;
  onClose: () => void;
  onStop: () => void;
  pending: boolean;
  phase: QuestionPhase;
  subject: string;
}) {
  const t = useExtracted();
  const { sitting } = phase;
  const [submitted, setSubmitted] = useState<FocusSubmission | null>(null);
  const stored = useSubmission(phase);
  const sent = submitted ?? stored;

  const retry =
    sent &&
    (() => {
      if ("stop" in sent) {
        onStop();
      } else {
        onAnswer(sent.answer, sent.durationMs);
      }
    });

  return (
    <PlacementQuestionScreen
      answered={sitting.answered}
      failures={sent ? Math.max(1, phase.failures) : phase.failures}
      submission={sent}
      onRetry={retry ?? undefined}
      onAnswer={(answer, durationMs) => {
        setSubmitted({ answer, durationMs });
        onAnswer(answer, durationMs);
      }}
      onClose={onClose}
      onStop={() => {
        setSubmitted({ stop: sitting.answered });
        onStop();
      }}
      pending={pending}
      question={phase.question}
      stopHint={
        sitting.hint === "manyUnknown"
          ? t(
              "Haven’t studied most of this yet? That’s fine. You can stop here and start learning.",
            )
          : undefined
      }
      subject={sitting.subject?.name ?? subject}
      total={sitting.questions}
      trueFalseLabels={phase.trueFalseLabels}
    />
  );
}

export function FocusTestFlow({
  actions,
  asked = false,
  goalId,
  host,
  firstLessonTitle = null,
  initial,
  onDone,
  plan = null,
  run,
  subject,
}: {
  actions: FocusTestActions;
  /** The learner asked for the test on the screen that led here, so it starts as it opens. */
  asked?: boolean;
  goalId: string;
  host: FocusTestHost;
  firstLessonTitle?: string | null;
  /** Where the test stood when the page was rendered, so a tap shows it at once. */
  initial?: PlacementOutcome | null;
  /** Leaves the test: onboarding saves its step, a plan goes back to it. False when it didn't. */
  onDone: () => Promise<boolean>;
  plan?: FocusTestPlanActions | null;
  run: GenerationRun | null;
  /** The goal's name, over a question whose subject isn't known. */
  subject: string;
}) {
  const analytics = useTestAnalytics({ goalId, surface: host, test: "focus" });
  const test = useFocusTest({ actions, analytics, asked, initial, onDone, run });
  const { failed, phase, pressed } = test;
  const onboarding = host === "onboarding";
  const sitting = phase.kind === "question" ? phase.sitting : null;

  useFirstQuestionShown({
    onShown: () =>
      sitting &&
      analytics.firstQuestionShown({
        attemptId: sitting.id,
        number: sitting.answered + 1,
        questions: sitting.questions,
      }),
    sitting: sitting && sitting.id,
  });

  const waitLeave = useWaitLeave(onboarding);
  const seeResult = useSeeResultLabel();

  // Only onboarding has a skip to save: a plan that's already there just goes back to itself.
  const skip = (button: "main" | "other") => test.onLeave({ button, closes: onboarding });

  const openScreen = (
    shown: Exclude<typeof phase, { kind: "invitation" | "loadFailed" | "loading" }>,
  ) => {
    switch (shown.kind) {
      case "waiting":
        return (
          <PlacementWaiting
            buildFailed={test.buildFailed}
            existingPlan={host === "plan"}
            onQuestions={test.continueWait}
            onSkip={() =>
              shown.answered ? test.onLeave({ button: "other", closes: true }) : skip("other")
            }
            poll={test.poll}
            questionsReady={test.questionsReady}
            retry={shown.startFailed ? test.onRetryWait : undefined}
            run={run}
            skip={shown.answered ? seeResult : waitLeave}
            skipFailed={failed}
            skipping={pressed === "other"}
          />
        );
      case "unavailable":
        return (
          <PlacementUnavailable
            failed={failed}
            onContinue={() => skip("main")}
            pending={test.isPending}
          />
        );
      case "question":
        return (
          <FocusTestQuestion
            key={`${shown.sitting.id}:${shown.question.itemId}`}
            onAnswer={test.answer(shown)}
            onClose={() =>
              analytics.left({
                attemptId: shown.sitting.id,
                number: shown.sitting.answered + 1,
                questions: shown.sitting.questions,
              })
            }
            onStop={() => test.stop(shown)}
            pending={test.isPending}
            phase={shown}
            subject={subject}
          />
        );
      case "ended":
        return <FocusTestEnded failed={failed} onFinish={test.onFinish} pending={test.isPending} />;
      case "checkpoint":
        return (
          <FocusTestCheckpoint
            failed={failed}
            focusTest={shown.focusTest}
            host={host}
            onContinueTest={test.onContinueTest}
            onDone={test.onDone}
            plan={plan}
            pressed={pressed}
          />
        );
      default:
        return shown satisfies never;
    }
  };

  switch (phase.kind) {
    case "loading":
      return <StepLoading />;
    case "loadFailed":
      return <StepLoadFailed onRetry={test.reopen} />;
    case "invitation":
      return (
        <FocusTestInvitation
          failed={failed}
          host={host}
          firstLessonTitle={firstLessonTitle}
          offers={phase.offers}
          onShown={() =>
            analytics.offered({
              preselected: toTestRow(phase.offers[0]),
              questions: phase.offers[0]?.questions,
              rows: onboarding
                ? ["first_lesson", "quick"]
                : phase.offers.map((offer) => toTestRow(offer)),
            })
          }
          onSkip={() => {
            analytics.notNow({ questions: phase.offers[0]?.questions });
            skip(onboarding ? "main" : "other");
          }}
          onStart={test.onStart}
          pressed={pressed}
          suggestsFocus={phase.focusTest.suggestsFocus}
        />
      );
    case "waiting":
    case "unavailable":
    case "question":
    case "ended":
    case "checkpoint":
      return <OnboardingTask>{openScreen(phase)}</OnboardingTask>;
    default:
      return phase satisfies never;
  }
}
