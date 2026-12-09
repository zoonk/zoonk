"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-contract";
import {
  type OnboardingAnswerInput,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { safeAsync } from "@zoonk/utils/error";
import { getString } from "@zoonk/utils/json";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useState, useTransition } from "react";
import { AnswersSaveError, ChangeSaveError } from "../_components/save-error";
import { useFormatDuration } from "../_utils/time-format";
import { usePoll } from "../_utils/use-poll";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import {
  type DayTooShort,
  type FlowState,
  getStepsAhead,
  goBack,
  isStepScreen,
  isWaitingForAnswers,
  openStep,
} from "./_utils/answered-step";
import { AnswersWait } from "./answers-wait";
import {
  type OnboardingActions,
  type OnboardingNavigation,
  type OnboardingRoutes,
  type RevealPlanActions,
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
import { EVERY_DAY } from "./steps/study-week";
import { type ScheduleDraft } from "./steps/use-schedule";
import { getFirstLesson, isRunStopped } from "./steps/wait-run";
import { useAnswerQueue } from "./use-answer-queue";
import { useFocusTitleOnNewScreen } from "./use-focus-title";

function DayTooShortWords({ goals, minutes }: DayTooShort) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return t(
    "{count, plural, one {Choose at least {time} a day for your # goal.} other {Choose at least {time} a day for your # goals.}}",
    { count: goals, time: formatDuration(minutes) },
  );
}

function StepSaveError({ dayTooShort }: { dayTooShort: DayTooShort | null }) {
  const words = dayTooShort && <DayTooShortWords {...dayTooShort} />;
  return <ChangeSaveError expected={Boolean(words)}>{words}</ChangeSaveError>;
}

type StepsFlowProps = {
  actions: OnboardingActions;
  /** The learner's buddy, to cheer on the plan; `null` is the default one, `undefined` not known yet. */
  buddy?: LearnBuddy | null;
  generation?: GenerationRun | null;
  initialPlan: RevealedPlan | null;
  isGuest: boolean;
  navigation: OnboardingNavigation;
  onboarding: OnboardingView;
  planActions: RevealPlanActions;
  routes: OnboardingRoutes;
  summaryAudience?: GoalAudience | null;
};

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

/** A refused time answer comes back with the minutes and days it sent; else what a date change kept. */
function pickScheduleDraft(
  kept: ScheduleDraft | null,
  input: OnboardingAnswerInput | undefined,
): ScheduleDraft | null {
  if (input?.question !== "schedule") {
    return kept;
  }

  return {
    days: input.studyDays ?? [...EVERY_DAY],
    picked: input.dailyMinutes,
    weekendOn: input.weekendMinutes !== undefined,
    weekendPicked: input.weekendMinutes ?? null,
  };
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

  if (refused?.step === state.current) {
    return <StepSaveError dayTooShort={refused.dayTooShort} />;
  }

  return null;
}

export function StepsFlow({
  actions,
  buddy,
  generation = null,
  initialPlan,
  isGuest,
  navigation,
  onboarding,
  planActions,
  routes,
  summaryAudience,
}: StepsFlowProps) {
  const { setState, state, ...queue } = useAnswerQueue({ actions, navigation, onboarding });
  const [scheduleDraft, setScheduleDraft] = useState<ScheduleDraft | null>(null);

  const restart = useStartOver({
    actions,
    dropAnswers: queue.dropAnswers,
    goalIds: state.view.goalIds,
    navigation,
  });

  // Current only when the page opened on the plan; after the steps the reveal reads it fresh.
  const pagePlan = (onboarding.steps[0] ?? "plan") === "plan" ? initialPlan : null;

  // What the learner sees ahead: the steps whose answers are on their way are behind them.
  const shown: FlowState = { ...state, view: { ...state.view, steps: getStepsAhead(state) } };
  const waitingOnAnswer = state.queue.waitingOn !== null && !state.queue.failed;
  const pending = waitingOnAnswer || restart.pending || queue.leaving;
  const close = queue.leaveControl("close", restart.pending);

  /** The screen moves on with the answer; it always took, so callers that wait for it go on at once. */
  const answer = (input: OnboardingAnswerInput) => {
    restart.clearFailure();
    queue.answer(input);
    return Promise.resolve(true);
  };

  const back = () => {
    // What the time screen kept for a date change is stale once the learner leaves it by Back.
    if (state.current === "schedule") {
      setScheduleDraft(null);
    }

    setState(goBack);
  };

  const changeDate = (draft: ScheduleDraft) => {
    setScheduleDraft(draft);
    setState((previous) => openStep({ state: previous, step: "targetDate" }));
  };

  const isPlan = state.current === "plan";
  const isProfile = isProfileQuestion(state.current);
  const showDots = isStepScreen(state.current) || isProfile;
  const profile = useProfileStepState(shown);
  useFocusTitleOnNewScreen(state.current);

  return (
    <StepsFlowFrame actions={actions} generation={generation} setState={setState} state={state}>
      <OnboardingFrame
        bar={{
          backDisabled: queue.leaving,
          end: isPlan ? null : (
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
          // Answers change in "Adjust" now, not by going back through the questions.
          onBack:
            state.history.length > 0 && !isPlan && !waitingOnAnswer && !close.busy
              ? back
              : undefined,
        }}
        failure={
          restart.failed ? (
            <StepSaveError dayTooShort={null} />
          ) : (
            getStepFailure({ onRetry: queue.retry, state })
          )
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
              isGuest={isGuest}
              onAnswer={answer}
              onPlacementDone={(attemptId) => answer({ attemptId, question: "placement" })}
              onViewChange={(view) => setState((previous) => ({ ...previous, view }))}
              pending={pending}
              plan={{ audience: summaryAudience, buddy, initialPlan: pagePlan, planActions }}
              profile={{ ...profile, lessonOpening: queue.lessonOpening }}
              routes={routes}
              run={generation}
              schedule={{
                draft: pickScheduleDraft(scheduleDraft, state.queue.refused?.input),
                onChangeDate: changeDate,
              }}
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
