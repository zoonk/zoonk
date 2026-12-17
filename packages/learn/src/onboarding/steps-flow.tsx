"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getString } from "@zoonk/utils/json";
import { Activity } from "react";
import { ChangeSaveError } from "../_components/save-error";
import { useAppLocale } from "../_utils/locale";
import { usePressGuard } from "../_utils/use-press-guard";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import {
  type FlowState,
  getShownCountry,
  getStepsAhead,
  goBack,
  isStepScreen,
  isWaitingForAnswers,
} from "./_utils/answered-step";
import { AnswersWait, getStepFailure } from "./answers-wait";
import { getGoalSubject } from "./goal-subject";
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
import { OnboardingRailProvider } from "./onboarding-rail";
import { OnboardingStepScreen } from "./onboarding-step-screen";
import { PlanReceipt } from "./plan-receipt";
import { QuestionWaitLessons, QuestionWaitProvider } from "./question-wait";
import { StepsBarEnd } from "./start-over-menu";
import { useProfileStepState } from "./steps/profile-step";
import { useFollowUpPage } from "./steps/question-steps";
import { useAnswerQueue } from "./use-answer-queue";
import { useFirstLesson } from "./use-first-lesson";
import { useFocusTitleOnNewScreen } from "./use-focus-title";
import { useQuestionWait } from "./use-question-wait";
import { useStartOver } from "./use-start-over";
import { useStepLabel } from "./use-step-label";

type StepsFlowProps = {
  actions: OnboardingActions;
  /** The learner's buddy, to cheer on the plan; `null` is the default one, `undefined` not known yet. */
  buddy?: LearnBuddy | null;
  generation?: GenerationRun | null;
  initialPlan: RevealedPlan | null;
  initialTest: InitialTest | null;
  navigation: OnboardingNavigation;
  onboarding: PathOnboardingView;
  /** Returns to the screen this opened from: the goal's card, or the plan whose questions are left. */
  onBackToCard?: () => void;
  openStop: OpenStop;
  /** Questions were left behind when lesson 1 was started, so the plan offers them. */
  questionsLeft?: boolean;
  routes: OnboardingRoutes;
  summaryAudience?: GoalAudience | null;
  /** The learner asked for every question left, so the screens show how many. */
  tailor?: boolean;
};

/** What the learner sees ahead: the steps whose answers are on their way are behind them. */
function toShownState(state: FlowState): FlowState {
  return {
    ...state,
    view: {
      ...state.view,
      contentCountry:
        state.current === "contentCountry" ? getShownCountry(state) : state.view.contentCountry,
      steps: getStepsAhead(state),
    },
  };
}

/** An answer that decides what follows keeps its screen until it's saved, as starting over does. */
function isHeld({ queue }: FlowState, restarting: boolean): boolean {
  return restarting || (queue.waitingOn !== null && !queue.failed);
}

function isQuestion({ current }: FlowState): boolean {
  return (isStepScreen(current) && current !== "placement") || isProfileQuestion(current);
}

/** What stays around every step's screen: the goal's receipt beside it, its clock and its announcer. */
function StepsFrame({
  children,
  state: { current, view },
  ...frame
}: React.ComponentProps<typeof OnboardingFrame> & { state: FlowState }) {
  return (
    <OnboardingClock
      goalId={view.goal.id}
      onboardingId={getString(view.goal.details, "onboardingId") ?? undefined}
      step={current}
    >
      <OnboardingRailProvider rail={<PlanReceipt goal={view.goal} />}>
        <OnboardingAnnouncer>
          <OnboardingFrame {...frame}>{children}</OnboardingFrame>
        </OnboardingAnnouncer>
      </OnboardingRailProvider>
    </OnboardingClock>
  );
}

/**
 * The step itself (`children`), or the wait for the answers before it. The lessons to try only
 * cover a question: what was picked or typed in it is there when the learner comes back.
 */
function FlowScreen({
  children,
  lessons,
  onRetry,
  state,
}: {
  children: React.ReactNode;
  lessons: React.ReactNode;
  onRetry: () => void;
  state: FlowState;
}) {
  return (
    <>
      {lessons}
      <Activity mode={lessons ? "hidden" : "visible"}>
        {isWaitingForAnswers(state) ? (
          <AnswersWait failed={state.queue.failed} onRetry={onRetry} />
        ) : (
          children
        )}
      </Activity>
    </>
  );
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
  questionsLeft = false,
  routes,
  summaryAudience,
  tailor = false,
}: StepsFlowProps) {
  const queue = useAnswerQueue({ actions, navigation, onBackToCard, onboarding, tailor });
  const { setState, state } = queue;
  const { view } = state;

  const firstLesson = useFirstLesson({
    generation,
    onRead: ({ firstLesson: read, generationId }) =>
      setState((current) =>
        current.view === view
          ? { ...current, view: { ...view, firstLesson: read, generationId } }
          : current,
      ),
    read: { firstLesson: view.firstLesson, generationId: view.generationId, goalId: view.goal.id },
    readFirstLesson: actions.readFirstLesson,
  });

  const behind = useQuestionWait({ firstLesson, generation, routes, state, tailor });

  const restart = useStartOver({ actions: queue, goalIds: state.view.goalIds, navigation });

  const shown = toShownState(state);
  const pending = queue.leaving || isHeld(state, restart.pending);

  /** The screen moves on with the answer; it always took, so callers that wait for it go on at once. */
  const answer = (input: OnboardingAnswer) => {
    restart.clearFailure();
    queue.answer(input);
    return Promise.resolve(true);
  };

  const followUp = useFollowUpPage(state, () => setState(goBack));
  const questionWait = isQuestion(state) ? behind.value : null;
  const picksLesson = questionWait !== null && behind.picksLesson;
  const subject = getGoalSubject(state.view.goal, useAppLocale());
  const profile = useProfileStepState(shown);
  const pressGuard = usePressGuard(followUp.screen);
  const backLabel = useStepLabel({ step: state.history.at(-1), view: state.view });
  const stepLabel = useStepLabel({ step: state.current, view: state.view });
  useFocusTitleOnNewScreen(picksLesson ? "lessons" : followUp.screen);

  const toPrevious = {
    backLabel: followUp.previousQuestion ?? backLabel,
    onBack: followUp.back ?? (onBackToCard && queue.leaveControl("card", restart.pending).onPress),
  };

  return (
    <StepsFrame
      state={state}
      bar={{
        ...(picksLesson ? { backLabel: stepLabel, onBack: behind.hideLessons } : toPrevious),
        backDisabled: pending,
        end: (
          <StepsBarEnd
            canSkipAll={profile.progress?.canSkipAll ?? false}
            disabled={pending}
            finishLater={queue.leaveControl("menu", restart.pending)}
            onSkipProfile={(forever) => void answer({ forever, question: "skipProfile" })}
            profile={isProfileQuestion(state.current)}
            onStartOver={restart.startOver}
          />
        ),
        leave: queue.leaveControl("close", restart.pending),
        middle: tailor && stepBarProgress({ ...shown, followUpIndex: followUp.page.index }),
        pressGuard,
      }}
      failure={
        restart.failed ? <ChangeSaveError /> : getStepFailure({ onRetry: queue.retry, state })
      }
    >
      <FlowScreen
        lessons={picksLesson && <QuestionWaitLessons subject={subject} value={questionWait} />}
        onRetry={queue.retry}
        state={state}
      >
        <QuestionWaitProvider value={questionWait}>
          <OnboardingStepScreen
            actions={actions}
            firstLesson={firstLesson}
            followUp={followUp.page}
            given={state.queue.given}
            initialTest={state.view === onboarding ? initialTest : null}
            onAnswer={answer}
            onPlacementDone={(attemptId) => answer({ attemptId, question: "placement" })}
            onTailor={questionsLeft ? () => navigation.toTailor(state.view.goal.id) : undefined}
            openStop={openStop}
            pending={pending}
            plan={{
              audience: summaryAudience,
              buddy,
              // Current only while the plan is as the page read it; after an answer the reveal reads it fresh.
              initialPlan: state.view === onboarding ? initialPlan : null,
            }}
            profile={profile}
            routes={routes}
            run={generation}
            step={state.current}
            subject={subject}
            tailor={tailor}
            toToday={navigation.toToday}
            view={shown.view}
          />
        </QuestionWaitProvider>
      </FlowScreen>
    </StepsFrame>
  );
}
