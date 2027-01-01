"use client";

import { type GoalAudience } from "@zoonk/core/goals/audience-contract";
import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type OnboardingView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { getString } from "@zoonk/utils/json";
import { ChangeSaveError } from "../_components/save-error";
import { usePressGuard } from "../_utils/use-press-guard";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GenerationRun } from "../generation/generation-run";
import {
  type FlowState,
  askRequired,
  getShownCountry,
  getStepsAhead,
  goBack,
  isWaitingForAnswers,
} from "./_utils/answered-step";
import { AnswersWait, getStepFailure } from "./answers-wait";
import { OnboardingBuddyContext } from "./buddy-says";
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
import { OnboardingRailContext } from "./onboarding-rail";
import { OnboardingStepScreen } from "./onboarding-step-screen";
import { PlanReceipt } from "./plan-receipt";
import { useAnswersWithMoments, useSetupIntro } from "./setup-intro";
import { StepsBarEnd } from "./start-over-menu";
import { useProfileStepState } from "./steps/profile-step";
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
  onboarding: OnboardingView;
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

/** An exam's choices come one screen at a time: which of its jobs, phases or papers, then that one's own. */
function getScreenKey({ current, view }: FlowState): string {
  return current === "examChoice"
    ? [current, ...view.examChoices.map(({ group }) => group)].join(" ")
    : current;
}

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
      <OnboardingRailContext value={<PlanReceipt goal={view.goal} instrument={view.instrument} />}>
        <OnboardingAnnouncer>
          <OnboardingFrame {...frame}>{children}</OnboardingFrame>
        </OnboardingAnnouncer>
      </OnboardingRailContext>
    </OnboardingClock>
  );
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

function previousStep({
  backLabel,
  state,
  setState,
  toCard,
}: {
  backLabel: string | undefined;
  state: FlowState;
  setState: React.Dispatch<React.SetStateAction<FlowState>>;
  toCard: (() => void) | undefined;
}) {
  return state.current === "plan"
    ? {}
    : { backLabel, onBack: state.history.length > 0 ? () => setState(goBack) : toCard };
}

export function StepsFlow({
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

  const {
    firstLesson,
    limit,
    run: followed,
  } = useFirstLesson({
    generation,
    onRead: ({ firstLesson: read, generationId, hold }, asking) =>
      setState((current) =>
        asking
          ? askRequired({ state: current, view: asking })
          : {
              ...current,
              view: {
                ...current.view,
                firstLesson: read,
                generationId,
                guide: { ...current.view.guide, lesson: { ...current.view.guide.lesson, hold } },
              },
            },
      ),
    paused: state.queue.answers.length > 0,
    read: {
      firstLesson: view.firstLesson,
      generationId: view.generationId,
      goalId: view.goal.id,
      hold: view.guide.lesson.hold,
    },
    readFirstLesson: (goalId) => actions.readFirstLesson(goalId, tailor),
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

  const required = state.view.required.includes(state.current);
  // One goal has one name: the one the choice, Learn and Full plan show.
  const subject = state.view.goal.displayName;
  const profile = useProfileStepState(shown);
  const asksProfile = isProfileQuestion(state.current);

  const canSkipAll =
    asksProfile &&
    shown.view.steps.some((step) => step !== state.current && isProfileQuestion(step));

  const pressGuard = usePressGuard(state.current);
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

  useFocusTitleOnNewScreen(intro ? "intro" : getScreenKey(state));

  const toCard = onBackToCard ? queue.leaveControl("card", restart.pending).onPress : undefined;

  const toPrevious = previousStep({ backLabel, setState, state, toCard });

  return (
    <OnboardingBuddyContext value={buddy ?? null}>
      <StepsFrame
        state={state}
        bar={{
          ...toPrevious,
          backDisabled: pending,
          // A question with no way past it has Back only. The exam's job is required too, but a
          // learner can leave to look it up.
          end: (!required || state.current === "target") && (
            <StepsBarEnd
              canSkipAll={canSkipAll}
              disabled={pending}
              finishLater={queue.leaveControl("menu", restart.pending)}
              onSkipProfile={(forever) => void answer({ forever, question: "skipProfile" })}
              profile={asksProfile}
              onStartOver={restart.startOver}
            />
          ),
          leave: queue.leaveControl("close", restart.pending),
          middle: tailor && showsDashes(state) && stepBarProgress(shown),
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
              given={state.queue.given}
              initialTest={state.view === onboarding ? initialTest : null}
              lessonLimit={limit}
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
                onAsking: (asking) =>
                  setState((current) => askRequired({ state: current, view: asking })),
                tailor,
              }}
              profile={profile}
              routes={routes}
              run={generation}
              step={state.current}
              subject={subject}
              toLearn={navigation.toLearn}
              view={shown.view}
            />
          )}
        </FlowScreen>
      </StepsFrame>
    </OnboardingBuddyContext>
  );
}
