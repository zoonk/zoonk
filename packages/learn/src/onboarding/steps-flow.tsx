"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getString } from "@zoonk/utils/json";
import { useState } from "react";
import { ChangeSaveError } from "../_components/save-error";
import { usePressGuard } from "../_utils/use-press-guard";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import { MissionDoneProvider, usePlayMissionDone } from "../missions/mission-done-layer";
import {
  type FlowState,
  getShownCountry,
  getStepsAhead,
  goBack,
  isStepScreen,
  isWaitingForAnswers,
} from "./_utils/answered-step";
import { AnswersWait, getStepFailure } from "./answers-wait";
import { OnboardingBuddyProvider } from "./buddy-says";
import { GoalOverview, type GoalOverviewPress } from "./goal-overview";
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
import { StepsBarEnd } from "./start-over-menu";
import { AboutYouIntro } from "./steps/about-you-intro";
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

/** A question the plan can be built without: asked only once the learner chose to personalize. */
function isOptionalStep({ current, view }: FlowState): boolean {
  return current !== "plan" && current !== "buddy" && !view.required.includes(current);
}

/**
 * Personalize waits for the learner's choice: the overview shows before the first optional question
 * of a goal opened to go on, such as an exam whose required question was just answered.
 */
function showsOverview({ state, tailor }: { state: FlowState; tailor: boolean }): boolean {
  const personalize = state.view.guide.steps.find((step) => step.key === "personalize");
  return !tailor && personalize?.state === "current" && isOptionalStep(state);
}

/** A setup whose answer finishes a mission plays its moment over the next screen. */
export function StepsFlow(props: StepsFlowProps) {
  return (
    <MissionDoneProvider buddy={props.buddy ?? null} exitHref={props.routes.today}>
      <SetupSteps {...props} />
    </MissionDoneProvider>
  );
}

/** The answers as the flow sends them: one that finished a mission plays its moment. */
function useAnswersWithMoments(actions: OnboardingActions): OnboardingActions {
  const playMissionDone = usePlayMissionDone();

  return {
    ...actions,
    answer: async (input) => {
      const outcome = await actions.answer(input);

      if (outcome.status === "saved") {
        playMissionDone(outcome.onboardingMissions, () => undefined);
      }

      return outcome;
    },
  };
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
  const [overviewPress, setOverviewPress] = useState<GoalOverviewPress | null>(null);
  const [aboutYouOpened, setAboutYouOpened] = useState(false);
  const overview = showsOverview({ state, tailor });
  const required = state.view.required.includes(state.current);
  const aboutYouIntro = isProfileQuestion(state.current) && !aboutYouOpened;
  // One goal has one name: the one the choice, Today and the Plan show.
  const subject = state.view.goal.displayName;
  const profile = useProfileStepState(shown);
  const pressGuard = usePressGuard(followUp.screen);
  const backLabel = useStepLabel({ step: state.history.at(-1), view: state.view });
  const stepLabel = useStepLabel({ step: state.current, view: state.view });
  useFocusTitleOnNewScreen(overview || aboutYouIntro ? "intro" : followUp.screen);

  /**
   * Personalize asks every question left; lesson 1 first saves the choice, so the build waits for
   * none of the plan's questions, and opens lesson 1 when it's ready.
   */
  const chooseStart = async (press: GoalOverviewPress) => {
    const goalId = state.view.goal.id;

    if (press === "personalize") {
      navigation.toTailor(goalId);
      return;
    }

    const outcome = await actions.answer({
      goalId,
      input: { question: "questionsLater" },
      tailor: false,
    });

    const lesson = firstLesson?.status === "ready" ? firstLesson : null;

    if (outcome.status !== "saved") {
      setOverviewPress(null);
      return;
    }

    navigation.toGoal(goalId, lesson ? { kind: "lesson", lessonId: lesson.id } : { kind: "setup" });
  };

  const toPrevious = {
    backLabel: followUp.previousQuestion ?? backLabel,
    onBack: followUp.back ?? (onBackToCard && queue.leaveControl("card", restart.pending).onPress),
  };

  return (
    <OnboardingBuddyProvider buddy={buddy ?? null}>
      <StepsFrame
        state={state}
        bar={{
          ...(state.current === "plan" ? {} : toPrevious),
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
            !required &&
            state.current !== "plan" &&
            stepBarProgress({ ...shown, followUpIndex: followUp.page.index }),
          pressGuard,
        }}
        failure={
          restart.failed ? <ChangeSaveError /> : getStepFailure({ onRetry: queue.retry, state })
        }
      >
        <FlowScreen onRetry={queue.retry} state={state}>
          {overview && (
            <GoalOverview
              guide={state.view.guide}
              kind={state.view.goal.kind}
              onPress={(press) => {
                setOverviewPress(press);
                void chooseStart(press);
              }}
              pressed={overviewPress}
              title={subject}
            />
          )}

          {!overview && aboutYouIntro && (
            <AboutYouIntro
              count={state.view.guide.aboutYouQuestions}
              onAnswerNow={() => setAboutYouOpened(true)}
              onLater={() => void answer({ forever: true, question: "skipProfile" })}
              pending={pending}
              questions={shown.view.steps.filter((step) => isProfileQuestion(step))}
            />
          )}

          {!overview && !aboutYouIntro && (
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
