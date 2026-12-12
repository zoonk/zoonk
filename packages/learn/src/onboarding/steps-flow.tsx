"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { safeAsync } from "@zoonk/utils/error";
import { getString } from "@zoonk/utils/json";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useState, useTransition } from "react";
import { AnswersSaveError, ChangeSaveError } from "../_components/save-error";
import { usePoll } from "../_utils/use-poll";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import { useProfileQuestionTitle } from "../profile-questions/profile-question-copy";
import {
  type FlowState,
  getShownCountry,
  getStepsAhead,
  goBack,
  isStepScreen,
  isWaitingForAnswers,
} from "./_utils/answered-step";
import { AnswersWait } from "./answers-wait";
import {
  type InitialTest,
  type OnboardingActions,
  type OnboardingAnswer,
  type OnboardingNavigation,
  type OnboardingRoutes,
  type OpenStop,
  type RevealedPlan,
} from "./onboarding-actions";
import { OnboardingAnnouncer } from "./onboarding-announcer";
import { stepBarProgress } from "./onboarding-bar";
import { OnboardingClock } from "./onboarding-clock";
import { OnboardingFrame } from "./onboarding-frame";
import { FirstLessonReadContext } from "./onboarding-host";
import { OnboardingRailProvider } from "./onboarding-rail";
import { OnboardingStepScreen } from "./onboarding-step-screen";
import { PlanReceipt } from "./plan-receipt";
import { StepsBarEnd } from "./start-over-menu";
import { PlanStartNoticeProvider } from "./steps/plan-start-notice";
import { useProfileStepState } from "./steps/profile-step";
import { getFirstLesson, isRunStopped } from "./steps/wait-run";
import { useAnswerQueue } from "./use-answer-queue";
import { useFocusTitleOnNewScreen } from "./use-focus-title";
import { useStepTapGuard } from "./use-step-tap-guard";

type StepsFlowProps = {
  actions: OnboardingActions;
  /** The learner's buddy, to cheer on the plan; `null` is the default one, `undefined` not known yet. */
  buddy?: LearnBuddy | null;
  generation?: GenerationRun | null;
  initialPlan: RevealedPlan | null;
  initialTest: InitialTest | null;
  navigation: OnboardingNavigation;
  onboarding: PathOnboardingView;
  onBackToCard?: () => void;
  openStop: OpenStop;
  routes: OnboardingRoutes;
  summaryAudience?: GoalAudience | null;
};

function useBackLabel(state: FlowState) {
  const t = useExtracted();
  const step = state.history.at(-1);
  const profile = useProfileQuestionTitle(step && isProfileQuestion(step) ? step : "work");

  if (!step) {
    return t("Here's what we understood");
  }

  if (isProfileQuestion(step)) {
    return profile;
  }

  switch (step) {
    case "purpose":
      return t("What you want from it");
    case "level":
      return state.view.examSubjects.length > 1 ? t("Subjects you know well") : t("Your level");
    case "contentCountry":
      return t("Country");
    case "reason":
      return t("Why you're learning it");
    case "examChoice":
      return t("Your exam");
    case "targetDate":
      return t("Date");
    case "role":
      return state.view.goal.details.purpose === "careerChange"
        ? t("Change careers")
        : t("What do you do at work?");
    case "buddy":
      return t("Choose your buddy");
    case "target":
      return t("Your target");
    case "followUps":
      return t("Tell us a bit more");
    case "plan":
    case "placement":
      return t("Goal");
    default:
      return step satisfies never;
  }
}

function FirstLessonRead({
  actions,
  generation,
  state,
  setState,
}: {
  actions: OnboardingActions;
  generation: GenerationRun | null;
  state: FlowState;
  setState: (update: (current: FlowState) => FlowState) => void;
}) {
  const firstLesson = getFirstLesson({
    read: state.view.firstLesson,
    readGenerationId: state.view.generationId,
    run: generation,
  });

  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const changed = () => setVisible(document.visibilityState === "visible");
    changed();
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);

  usePoll({
    active:
      visible &&
      (generation?.ended || isRunStopped(generation)) &&
      firstLesson?.status === "writing",
    intervalMs: 3000,
    key: `${state.view.goal.id}:${generation?.id ?? state.view.generationId}`,
    onPoll: async (signal) => {
      const opened = state.view;

      const view = {
        ...opened,
        firstLesson: await actions.readFirstLesson(opened.goal.id),
        generationId: generation?.id ?? opened.generationId,
      };

      setState((current) =>
        !signal.aborted && current.view === opened ? { ...current, view } : current,
      );
    },
  });

  return null;
}

function StepsFlowFrame({
  children,
  ...props
}: Parameters<typeof FirstLessonRead>[0] & { children: ReactNode }) {
  const { state, generation } = props;

  return (
    <FirstLessonReadContext value={<FirstLessonRead {...props} />}>
      <OnboardingClock
        goalId={state.view.goal.id}
        onboardingId={getString(state.view.goal.details, "onboardingId") ?? undefined}
        run={generation}
        step={state.current}
      >
        <OnboardingRailProvider rail={<PlanReceipt goal={state.view.goal} />}>
          <OnboardingAnnouncer>{children}</OnboardingAnnouncer>
        </OnboardingRailProvider>
      </OnboardingClock>
    </FirstLessonReadContext>
  );
}

/** Start over drops the answers still on their way, then sets the goals aside. */
function useStartOver({
  actions,
  dropAnswers,
  goalIds,
  navigation,
}: {
  actions: Pick<OnboardingActions, "startOver">;
  dropAnswers: () => void;
  goalIds: string[];
  navigation: Pick<OnboardingNavigation, "toStart">;
}) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const startOver = () => {
    setFailed(false);
    dropAnswers();

    startTransition(async () => {
      const { error } = await safeAsync(() => actions.startOver(goalIds));

      if (error) {
        setFailed(true);
        return;
      }

      navigation.toStart();
    });
  };

  return { clearFailure: () => setFailed(false), failed, pending, startOver };
}

/** Nothing when nothing failed, so the bar keeps no room for it. A gate's own bar holds Try again. */
function getStepFailure({ onRetry, state }: { onRetry: () => void; state: FlowState }) {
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

export function StepsFlow({
  actions,
  buddy,
  generation = null,
  initialPlan,
  initialTest,
  navigation,
  onboarding,
  onBackToCard,
  openStop,
  routes,
  summaryAudience,
}: StepsFlowProps) {
  const queue = useAnswerQueue({ actions, navigation, onBackToCard, onboarding });
  const { setState, state } = queue;

  const restart = useStartOver({
    actions,
    dropAnswers: queue.dropAnswers,
    goalIds: state.view.goalIds,
    navigation,
  });

  // Current only while the plan is as the page read it; after an answer the reveal reads it fresh.
  const pagePlan = state.view === onboarding ? initialPlan : null;

  // What the learner sees ahead: the steps whose answers are on their way are behind them.
  const shown: FlowState = {
    ...state,
    view: {
      ...state.view,
      contentCountry:
        state.current === "contentCountry" ? getShownCountry(state) : state.view.contentCountry,
      steps: getStepsAhead(state),
    },
  };

  const waitingOnAnswer = state.queue.waitingOn !== null && !state.queue.failed;
  const pending = waitingOnAnswer || restart.pending || queue.leaving;
  const close = queue.leaveControl("close", restart.pending);

  /** The screen moves on with the answer; it always took, so callers that wait for it go on at once. */
  const answer = (input: OnboardingAnswer) => {
    restart.clearFailure();
    queue.answer(input);
    return Promise.resolve(true);
  };

  const backLabel = useBackLabel(state);
  const tapGuard = useStepTapGuard(state.current);
  const previous = state.history.at(-1);
  const isProfile = isProfileQuestion(state.current);
  const showDots = isStepScreen(state.current) || isProfile;
  const profile = useProfileStepState(shown);
  useFocusTitleOnNewScreen(state.current);

  return (
    <StepsFlowFrame actions={actions} generation={generation} setState={setState} state={state}>
      <OnboardingFrame
        bar={{
          backDisabled: pending,
          backLabel,
          end: (
            <StepsBarEnd
              canSkipAll={profile.progress?.canSkipAll ?? false}
              disabled={pending}
              finishLater={queue.leaveControl("menu", restart.pending)}
              onSkipProfile={(forever) => void answer({ forever, question: "skipProfile" })}
              profile={isProfile}
              onStartOver={restart.startOver}
            />
          ),
          leave: close,
          middle: stepBarProgress(shown),
          onBack: previous
            ? () => setState(goBack)
            : onBackToCard && queue.leaveControl("card", restart.pending).onPress,
          tapGuard,
        }}
        failure={
          restart.failed ? <ChangeSaveError /> : getStepFailure({ onRetry: queue.retry, state })
        }
      >
        {/* Placement follows the run itself, so only the questions say it stopped. */}
        <PlanStartNoticeProvider
          run={showDots && state.current !== "placement" ? generation : null}
        >
          {isWaitingForAnswers(state) ? (
            <AnswersWait failed={state.queue.failed} onRetry={queue.retry} />
          ) : (
            <OnboardingStepScreen
              actions={actions}
              initialTest={state.view === onboarding ? initialTest : null}
              onAnswer={answer}
              onPlacementDone={(attemptId) => answer({ attemptId, question: "placement" })}
              openStop={openStop}
              pending={pending}
              plan={{ audience: summaryAudience, buddy, initialPlan: pagePlan }}
              profile={profile}
              routes={routes}
              run={generation}
              step={state.current}
              toToday={navigation.toToday}
              view={shown.view}
            />
          )}
        </PlanStartNoticeProvider>
      </OnboardingFrame>
    </StepsFlowFrame>
  );
}
