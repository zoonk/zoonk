import { isSituationStep } from "@zoonk/core/lesson-player/lesson-run";
import { checksEachPair } from "@zoonk/learn/_components/match-board-state";
import { type QuestionAction } from "@zoonk/learn/_components/question-actions";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { getChallengeScreenIn } from "./_utils/challenge-progress";
import { canGoBack } from "./_utils/lesson-back";
import { isAtEnd } from "./_utils/lesson-end";
import { continueStopsAt } from "./_utils/lesson-flow";
import { getHyperdriveStreak } from "./_utils/lesson-hyperdrive";
import { getOrderNoticeStepId, getOtherOrder } from "./_utils/lesson-order";
import {
  getPrefilledRule,
  getQuickCheckQueue,
  isReadStep,
  isSituationRule,
} from "./_utils/lesson-steps";
import { type ExplainingStep, getStruggleOffer } from "./_utils/lesson-struggle";
import { type LessonPlayerState, getCurrentStep } from "./lesson-player-state";
import { type LessonPlayerAnswer, type PlayableLibraryStep } from "./lesson-player-types";
import { getSimulationAction } from "./steps/simulation/simulation-action";

/**
 * `reveal`: an opening guess with nothing picked shows its answer, counting for nothing.
 * `tryAgain`: a first miss the learner fixes themselves gives the answer back.
 */
type LessonPrimaryAction = {
  action: "check" | "continue" | "reveal" | "tryAgain";
  busy: boolean;
  disabled: boolean;
  label: QuestionAction;
};

type LessonOrderValue = LessonPlayerState["order"]["current"];

export type LessonScreen = {
  canGoBack: boolean;
  canGoForward: boolean;
  canKnowThis: boolean;
  hyperdriveStreak: number | null;
  orderNotice: LessonOrderValue | null;
  otherOrder: LessonOrderValue | null;
  primary: LessonPrimaryAction | null;
  progress: { current: number; total: number };
  segments: TaskSegment[];
  quickCheck: { current: number; total: number } | null;
  /** The question came back after a miss: this is its second try. */
  secondTry: boolean;
  step: PlayableLibraryStep | null;
  struggleOffer: ExplainingStep | null;
  unsentAnswer: boolean;
};

const WORD_OR_NUMBER = /[\p{L}\p{N}]/u;

/** A sign or a stray mark alone, such as "-" from the sign key, isn't an answer yet. */
function hasText(text: string): boolean {
  return WORD_OR_NUMBER.test(text);
}

function isAnswerReady(answer: LessonPlayerAnswer | undefined): boolean {
  if (!answer) {
    return false;
  }

  if (answer.kind === "typedAnswer" || answer.kind === "spokenAnswer") {
    return hasText(answer.text);
  }

  return true;
}

function hasUnsentAnswer(state: LessonPlayerState, step: PlayableLibraryStep | null): boolean {
  const awaitingCheck = state.phase === "playing" || state.phase === "checking";
  const answer = step && awaitingCheck ? state.answers[step.id] : undefined;

  return (
    (answer?.kind === "typedAnswer" || answer?.kind === "spokenAnswer") && hasText(answer.text)
  );
}

function getReadLabel(state: LessonPlayerState, step: PlayableLibraryStep): QuestionAction {
  if (step.kind === "workedExample" && (state.revealed[step.id] ?? 1) < step.content.steps.length) {
    return "nextStep";
  }

  return "continue";
}

/** A reply is sent; a board checked pair by pair or code the learner runs checks itself, so its action waits as Continue. */
function getCheckLabel(step: PlayableLibraryStep): QuestionAction {
  if (step.kind === "reply") {
    return "send";
  }

  const selfChecks =
    checksEachPair(step) || (step.kind === "activity" && step.content.template === "codeRunner");

  return selfChecks ? "continue" : "check";
}

const CONTINUE: LessonPrimaryAction = {
  action: "continue",
  busy: false,
  disabled: false,
  label: "continue",
};

/** Check on a decision moves on in the client; the last result's Continue is the case's one server check. */
function getChallengeAction(
  state: LessonPlayerState,
  step: Extract<PlayableLibraryStep, { kind: "challenge" }>,
): LessonPrimaryAction {
  const screen = getChallengeScreenIn(state, step);

  if (screen.stage === "intro") {
    return { ...CONTINUE, label: "start" };
  }

  if (screen.stage === "decide" && !screen.locked) {
    return { ...CONTINUE, disabled: !screen.pendingChoiceId, label: "check" };
  }

  if (screen.stage === "result" && screen.isLast && state.challengeBack === 0) {
    return { ...CONTINUE, action: "check" };
  }

  return CONTINUE;
}

function getAnswerAction(state: LessonPlayerState, step: PlayableLibraryStep): LessonPrimaryAction {
  const simulation = getSimulationAction(state, step);

  if (simulation) {
    return simulation;
  }

  if (isReadStep(step)) {
    return { action: "continue", busy: false, disabled: false, label: getReadLabel(state, step) };
  }

  if (isSituationRule(step)) {
    return {
      action: "continue",
      busy: false,
      disabled: !isAnswerReady(state.answers[step.id] ?? getPrefilledRule(step) ?? undefined),
      label: "continue",
    };
  }

  if (step.kind === "challenge") {
    return getChallengeAction(state, step);
  }

  if (isSituationStep(step)) {
    return { action: "check", busy: false, disabled: !state.answers[step.id], label: "seeResult" };
  }

  if (step.kind === "hook") {
    return {
      action: state.answers[step.id] ? "check" : "reveal",
      busy: false,
      disabled: false,
      label: "seeAnswer",
    };
  }

  return {
    action: "check",
    busy: false,
    disabled: !isAnswerReady(state.answers[step.id]),
    label: getCheckLabel(step),
  };
}

function getPrimaryAction(
  state: LessonPlayerState,
  step: PlayableLibraryStep,
): LessonPrimaryAction | null {
  if (state.phase === "completed" || state.run.status === "refused") {
    return null;
  }

  if (state.phase === "feedback") {
    return CONTINUE;
  }

  if (state.missedTry) {
    return { action: "tryAgain", busy: false, disabled: false, label: "tryAgain" };
  }

  const action = getAnswerAction(state, step);
  return state.phase === "checking" ? { ...action, busy: true, disabled: true } : action;
}

function canTurnForward(state: LessonPlayerState, step: PlayableLibraryStep | null): boolean {
  if (!step || state.run.status === "refused") {
    return false;
  }

  return (
    state.phase === "feedback" ||
    state.challengeBack > 0 ||
    (state.phase === "playing" && isReadStep(step))
  );
}

/** A retry or a quick check starts its screen over, so only a first copy keeps the run's answer. */
function hasRunAnswer(state: LessonPlayerState, index: number): boolean {
  const stepId = state.queue[index] ?? "";

  return (
    !state.quickCheck &&
    state.queue.indexOf(stepId) === index &&
    (stepId in state.results || stepId in state.firstVerdicts)
  );
}

/** A screen Previous went back over, or a retry answered before going back, is still finished. */
function wasPassed(state: LessonPlayerState, index: number): boolean {
  const stepId = state.queue[index] ?? "";

  if (state.quickCheck) {
    return false;
  }

  return state.queue.indexOf(stepId) === index
    ? state.passed.includes(stepId)
    : stepId in state.firstAttempts && stepId in state.results;
}

function isDone(state: LessonPlayerState, index: number): boolean {
  if (index < state.position || isAtEnd(state)) {
    return true;
  }

  if (index === state.position) {
    return state.phase === "feedback";
  }

  return hasRunAnswer(state, index) || wasPassed(state, index) || !continueStopsAt(state, index);
}

function getDoneSegment(state: LessonPlayerState, index: number): TaskSegment {
  const stepId = state.queue[index] ?? "";
  const isFirstCopy = state.queue.indexOf(stepId) === index;
  const result = state.results[stepId];
  const shown = isFirstCopy ? (state.firstAttempts[stepId]?.result ?? result) : result;
  const verdict = isFirstCopy ? state.firstVerdicts[stepId] : result?.isCorrect;

  if (verdict === undefined) {
    return "done";
  }

  if (verdict) {
    return "right";
  }

  return shown && shown.score !== null && shown.score > 0 ? "almost" : "wrong";
}

function endsOnMap(state: LessonPlayerState): boolean {
  return state.hasMap && !state.quickCheck && !state.completion?.testedOut;
}

function getMapSegment(state: LessonPlayerState): TaskSegment {
  if (state.phase === "map") {
    return "current";
  }

  return state.phase === "completed" ? "done" : "ahead";
}

function getSegments(state: LessonPlayerState): TaskSegment[] {
  const screens = state.queue.map((_, index): TaskSegment => {
    if (isDone(state, index)) {
      return getDoneSegment(state, index);
    }

    if (index === state.position) {
      return "current";
    }

    return state.queue.indexOf(state.queue[index] ?? "") < index ? "returns" : "ahead";
  });

  return endsOnMap(state) ? [...screens, getMapSegment(state)] : screens;
}

function getProgress(segments: TaskSegment[]): LessonScreen["progress"] {
  const done = segments.filter(
    (segment) => segment !== "ahead" && segment !== "current" && segment !== "returns",
  );

  return { current: done.length, total: segments.length };
}

function getScreenActions(
  state: LessonPlayerState,
  step: PlayableLibraryStep | null,
): Pick<LessonScreen, "canGoBack" | "canGoForward" | "primary"> {
  if (state.phase === "map" && state.run.status !== "refused") {
    return { canGoBack: canGoBack(state), canGoForward: true, primary: CONTINUE };
  }

  return {
    canGoBack: step ? canGoBack(state) : false,
    canGoForward: canTurnForward(state, step),
    primary: step && getPrimaryAction(state, step),
  };
}

/** A part-right answer is a miss too. */
const MISSED = new Set<TaskSegment>(["almost", "wrong"]);

/** The lesson's answers at its end. */
export function countLessonAnswers(segments: readonly TaskSegment[]) {
  return {
    correctCount: segments.filter((segment) => segment === "right").length,
    incorrectCount: segments.filter((segment) => MISSED.has(segment)).length,
  };
}

export function getLessonScreen(state: LessonPlayerState): LessonScreen {
  const step = isAtEnd(state) ? null : getCurrentStep(state);
  const isPlaying = state.phase === "playing" && state.run.status !== "refused";
  const segments = getSegments(state);

  return {
    ...getScreenActions(state, step),
    canKnowThis:
      isPlaying &&
      !state.quickCheck &&
      step?.kind === "explanation" &&
      getQuickCheckQueue(state).length > 0,
    hyperdriveStreak:
      state.phase === "feedback" && step ? getHyperdriveStreak({ state, stepId: step.id }) : null,
    orderNotice:
      isPlaying && step && getOrderNoticeStepId(state) === step.id ? state.order.current : null,
    otherOrder: getOtherOrder(state),
    progress: getProgress(segments),
    quickCheck: state.quickCheck ? { current: state.position, total: state.queue.length } : null,
    secondTry: !state.quickCheck && step !== null && state.queue.indexOf(step.id) < state.position,
    segments,
    step,
    struggleOffer: getStruggleOffer(state),
    unsentAnswer: hasUnsentAnswer(state, step),
  };
}
