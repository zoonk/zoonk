"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getString } from "@zoonk/utils/json";
import { ChangeSaveError } from "../_components/save-error";
import { usePressGuard } from "../_utils/use-press-guard";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import { MissionDoneProvider } from "../missions/mission-done-layer";
import {
  type FlowState,
  getShownCountry,
  getStepsAhead,
  goBack,
  isWaitingForAnswers,
} from "./_utils/answered-step";
import { AnswersWait, getStepFailure } from "./answers-wait";
import { OnboardingBuddyProvider } from "./buddy-says";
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
import { useAnswersWithMoments, useSetupIntro } from "./setup-intro";
import { StepsBarEnd } from "./start-over-menu";
import { useProfileStepState } from "./steps/profile-step";
import { useFollowUpPage } from "./steps/question-steps";
import { getRunStop } from "./steps/wait-run";
import { useAnswerQueue } from "./use-answer-queue";
import { useFirstLesson } from "./use-first-lesson";
import { useFocusTitleOnNewScreen } from "./use-focus-title";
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
  /** Opened right after the goal was made, its overview still to show. */
  overview?: boolean;
  /** Questions were left behind when lesson 1 was started, so the plan offers them. */
  questionsLeft?: boolean;
  routes: OnboardingRoutes;
  summaryAudience?: GoalAudience | null;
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

/** The waits and the plan are where the questions led: leaving, not going back. */
function getPrevious({
  backLabel,
  followUp,
  state,
  toCard,
}: {
  backLabel: string | undefined;
  followUp: { back?: (() => void) | null; previousQuestion?: string | null };
  state: FlowState;
  toCard: (() => void) | undefined;
}) {
  if (state.current === "plan") {
    return {};
  }

  return { backLabel: followUp.previousQuestion ?? backLabel, onBack: followUp.back ?? toCard };
}

/** The dashes count the questions: a required one and the waits have none. */
function showsDashes({ current, view }: FlowState): boolean {
  return current !== "plan" && !view.required.includes(current);
}

function FlowScreen({
  children,
  onRetry,
  state,
}: {
  children: React.ReactNode;
  onRetry: () => void;
  state: FlowState;
}) {
  return isWaitingForAnswers(state) ? (
    <AnswersWait failed={state.queue.failed} onRetry={onRetry} />
  ) : (
    children
  );
}

/** A setup whose answer finishes a mission plays its moment over the next screen. */
export function StepsFlow(props: StepsFlowProps) {
  return (
    <MissionDoneProvider buddy={props.buddy ?? null} exitHref={props.routes.today}>
      <SetupSteps {...props} />
    </MissionDoneProvider>
  );
}

function SetupSteps({
  actions: sentActions,
  buddy,
  generation = null,
  initialPlan,
  initialTest,
  navigation,
  onboarding,
  onBackToCard,
  openStop,
  overview = false,
  questionsLeft = false,
  routes,
  summaryAudience,
  tailor = false,
}: StepsFlowProps) {
  const actions = useAnswersWithMoments(sentActions);
  const queue = useAnswerQueue({ actions, navigation, onBackToCard, onboarding, tailor });
  const { setState, state } = queue;
  const { view } = state;

  const { firstLesson, run: followed } = useFirstLesson({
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
  const required = state.view.required.includes(state.current);
  // One goal has one name: the one the choice, Today and the Plan show.
  const subject = state.view.goal.displayName;
  const profile = useProfileStepState(shown);
  const pressGuard = usePressGuard(followUp.screen);
  const backLabel = useStepLabel({ step: state.history.at(-1), view: state.view });

  const intro = useSetupIntro({
    actions,
    firstLesson,
    navigation,
    onLater: () => void answer({ forever: true, question: "skipProfile" }),
    overview,
    pending,
    shown,
    state,
  });

  useFocusTitleOnNewScreen(intro ? "intro" : followUp.screen);

  const toPrevious = getPrevious({
    backLabel,
    followUp,
    state,
    toCard: onBackToCard && queue.leaveControl("card", restart.pending).onPress,
  });

  return (
    <OnboardingBuddyProvider buddy={buddy ?? null}>
      <StepsFrame
        state={state}
        bar={{
          ...toPrevious,
          backDisabled: pending,
          // A required question has Back only: nothing to put off, nothing to skip.
          end: !required && (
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
          middle:
            tailor &&
            showsDashes(state) &&
            stepBarProgress({ ...shown, followUpIndex: followUp.page.index }),
          pressGuard,
        }}
        failure={
          restart.failed ? <ChangeSaveError /> : getStepFailure({ onRetry: queue.retry, state })
        }
      >
        <FlowScreen onRetry={queue.retry} state={state}>
          {intro ?? (
            <OnboardingStepScreen
              actions={actions}
              firstLesson={firstLesson}
              followUp={followUp.page}
              given={state.queue.given}
              initialTest={state.view === onboarding ? initialTest : null}
              lessonStop={getRunStop(followed)}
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
          )}
        </FlowScreen>
      </StepsFrame>
    </OnboardingBuddyProvider>
  );
}
