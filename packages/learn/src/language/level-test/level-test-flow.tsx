"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { type LanguageLevelTestView } from "@zoonk/core/language/level-test/level-test-contract";
import { OnboardingTask } from "../../onboarding/onboarding-frame";
import { PlanReceipt } from "../../onboarding/plan-receipt";
import { PlacementDone } from "../../onboarding/steps/placement-screens";
import { useWaitLeave } from "../../onboarding/steps/placement-waiting";
import { StepLoadFailed, StepLoading } from "../../onboarding/steps/step-parts";
import {
  type TestAnalytics,
  useFirstQuestionShown,
  useTestAnalytics,
} from "../../placement-test/use-test-analytics";
import { LevelTestOfferStep } from "./level-test-offer";
import { type LevelTestPhase } from "./level-test-phase";
import { LevelTestPreparing } from "./level-test-preparing";
import { LevelTestQuestion, useLevelTestAudio } from "./level-test-questions";
import { LevelResult, type OwnLanguage } from "./level-test-results";
import {
  type LanguagePlanTestActions,
  type LevelTestHost,
  useLanguagePlanTest,
} from "./use-language-plan-test";

export type { LanguagePlanTestActions } from "./use-language-plan-test";

/** Says the first question the learner sees of the level test. */
function useQuestionShown({
  analytics,
  phase,
}: {
  analytics: TestAnalytics;
  phase: LevelTestPhase;
}) {
  const asked = phase.kind === "test" ? phase : null;

  useFirstQuestionShown({
    onShown: () =>
      asked &&
      analytics.firstQuestionShown({
        attemptId: asked.attemptId,
        number: asked.test.answered + 1,
        questions: asked.test.total,
      }),
    sitting: asked && asked.attemptId,
  });
}

type LanguagePlanTestProps = {
  actions: LanguagePlanTestActions;
  goalId: string;
  /** Onboarding's plan so far, beside the result. */
  goal?: GoalPathView;
  host: LevelTestHost;
  /** Where the test stood when the page was rendered, so a tap shows it at once. */
  initial?: LanguageLevelTestView | null;
  /** Leaves the test: onboarding goes on with setup, the Plan is read again. False when it didn't. */
  onLeave: () => Promise<boolean>;
  /** Opens a lesson from a result on the Plan. */
  onStartLesson?: (lessonId: string) => Promise<boolean>;
  /** Opens a level's test-out on its own screen; false when it couldn't start. */
  onStartTestOut?: (level: string) => Promise<boolean>;
  /** Onboarding's offer, on the result, to use the app in the learner's own language. */
  ownLanguage?: OwnLanguage;
  targetLanguage: string;
  /** Opened from a lesson's offer to test out of a level, so that choice comes picked. */
  testOutFirst?: boolean;
  /** The next level the learner can test out of; null when none is left. */
  testOutLevel: string | null;
};

export function LanguagePlanTestFlow({
  actions,
  goal,
  goalId,
  host,
  initial,
  onLeave,
  onStartLesson,
  onStartTestOut,
  ownLanguage,
  targetLanguage,
  testOutFirst = false,
  testOutLevel,
}: LanguagePlanTestProps) {
  const { surface } = host;
  const analytics = useTestAnalytics({ goalId, surface, test: "language" });
  const test = useLanguagePlanTest({ actions, analytics, host, initial, onLeave, onStartTestOut });
  const { failed, pressed } = test;

  const phase =
    testOutFirst && testOutLevel && test.phase.kind === "result" && test.phase.offer
      ? { kind: "offer" as const, offer: test.phase.offer }
      : test.phase;

  const onboarding = surface === "onboarding";
  const waitLeave = useWaitLeave(onboarding);
  useQuestionShown({ analytics, phase });

  const audioArriving = useLevelTestAudio({
    onRead: (view) => {
      if (phase.kind === "test") {
        test.onView(phase.attemptId)(view);
      }
    },
    read: actions.get,
    test: phase.kind === "test" ? phase.test : null,
  });

  const openScreen = (
    shown: Exclude<LevelTestPhase, { kind: "loadFailed" | "loading" | "offer" }>,
  ) => {
    switch (shown.kind) {
      case "waiting":
        return (
          <LevelTestPreparing
            leave={waitLeave}
            onSkip={() => test.onLeave("other")}
            run={test.bankRun}
            skipping={pressed === "other"}
          />
        );
      case "test":
        return (
          <LevelTestQuestion
            audioArriving={audioArriving}
            failures={shown.failures}
            onAnswer={test.onAnswer(shown)}
            onClose={() =>
              analytics.left({
                attemptId: shown.attemptId,
                number: shown.test.answered + 1,
                questions: shown.test.total,
              })
            }
            onStop={() => test.onStop(shown.attemptId)}
            pending={test.isPending}
            targetLanguage={targetLanguage}
            test={shown.test}
          />
        );
      case "finish":
        return (
          <PlacementDone
            failed={failed}
            onContinue={() => test.onStop(shown.attemptId)}
            pending={test.isPending}
          />
        );
      case "result": {
        const { offer } = shown;
        const next = offer ? testOutLevel : shown.nextTestOutLevel;

        return (
          <LevelResult
            failed={failed}
            onDone={() => test.onLeave("main")}
            onRetake={offer ? () => test.onRetake(offer) : undefined}
            onStartLesson={(lessonId) => {
              analytics.lessonStarted({ attemptId: shown.result?.attemptId, lessonId });
              test.onOpenLesson(lessonId, onStartLesson);
            }}
            onTestOut={(level) => test.onTestOut(level, "other")}
            onUndo={actions.undo}
            onboarding={onboarding}
            ownLanguage={ownLanguage}
            pressed={pressed}
            rail={goal && <PlanReceipt goal={goal} testRanges={shown.result?.ranges ?? null} />}
            result={shown.result}
            targetLanguage={targetLanguage}
            testOutLevel={onboarding ? null : next}
          />
        );
      }
      default:
        return shown satisfies never;
    }
  };

  switch (phase.kind) {
    case "loading":
      return <StepLoading />;
    case "loadFailed":
      return <StepLoadFailed onRetry={test.reopen} />;
    case "offer":
      return (
        <LevelTestOfferStep
          analytics={analytics}
          firstLessonTitle={host.surface === "onboarding" ? host.firstLessonTitle : null}
          offer={phase.offer}
          onStartTestOut={(level) => test.onTestOut(level, "main")}
          onboarding={onboarding}
          targetLanguage={targetLanguage}
          test={test}
          testOutFirst={testOutFirst}
          testOutLevel={testOutLevel}
        />
      );
    case "waiting":
    case "test":
    case "finish":
    case "result":
      return <OnboardingTask>{openScreen(phase)}</OnboardingTask>;
    default:
      return phase satisfies never;
  }
}
