import { checksEachPair } from "@zoonk/learn/_components/match-board-state";
import { type QuestionAction } from "@zoonk/learn/_components/question-actions";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { answersOnTouch, isHandsOn } from "../activities/_utils/hands-on-tools";
import { practiceReady } from "../activities/_utils/practice-controls";
import { awaitsDrawnPlay, getFirstTaps, isDrawnBoard } from "./_utils/drawn-steps";
import { canGoBack } from "./_utils/lesson-back";
import { isAtEnd } from "./_utils/lesson-end";
import { continueStopsAt } from "./_utils/lesson-flow";
import { getHyperdriveStreak } from "./_utils/lesson-hyperdrive";
import { practicePlace } from "./_utils/lesson-place";
import {
  endsInProduct,
  getExplanationsAfter,
  getQuickCheckQueue,
  isQuestionStep,
  isReadStep,
} from "./_utils/lesson-steps";
import { isStruggling } from "./_utils/lesson-struggle";
import { hasText, isAnswerReady } from "./_utils/ready-answer";
import { getHeaderSegments } from "./lesson-header-segments";
import { type LessonPlayerState, getCurrentStep } from "./lesson-player-state";
import { type PlayableLibraryStep } from "./lesson-player-types";

/**
 * `reveal`: an opening guess with nothing picked shows its answer, counting for nothing.
 * `tryAgain`: a first miss the learner fixes themselves gives the answer back.
 */
type LessonPrimaryAction = {
  action: "startPractice" | "check" | "continue" | "reveal" | "tryAgain";
  busy: boolean;
  disabled: boolean;
  label: QuestionAction;
};

export type LessonScreen = {
  canExplainFirst: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  canKnowThis: boolean;
  hyperdriveStreak: number | null;
  notebook?: boolean;
  practicingAgain?: boolean;
  practice: ReturnType<typeof practicePlace>;
  primary: LessonPrimaryAction | null;
  progress: { current: number; total: number };
  segments: TaskSegment[];
  quickCheck: { current: number; total: number } | null;
  /** Nothing comes after it: its button leads into the product, or the lesson can only start again. */
  isLast: boolean;
  /** The question came back after a miss: this is its second try. */
  secondTry: boolean;
  step: PlayableLibraryStep | null;
  isStruggling: boolean;
  unsentAnswer: boolean;
};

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

/** Tools whose last move is the answer. */
const SELF_CHECKING: ReadonlySet<string> = new Set(["codeRunner", "codeTracer", "processOrder"]);

/** A reply is sent; a board checked pair by pair or code the learner runs checks itself, so its action waits as Continue. */
export function getCheckLabel(step: PlayableLibraryStep): QuestionAction {
  if (step.kind === "activity" && step.content.check.kind === "explore") {
    return "seeResult";
  }

  if (step.kind === "reply") {
    return "send";
  }

  const selfChecks =
    checksEachPair(step) ||
    isDrawnBoard(step) ||
    (step.kind === "activity" &&
      (SELF_CHECKING.has(step.content.template) || answersOnTouch(step.content)));

  return selfChecks ? "continue" : "check";
}

const CONTINUE: LessonPrimaryAction = {
  action: "continue",
  busy: false,
  disabled: false,
  label: "continue",
};

function getAnswerAction(state: LessonPlayerState, step: PlayableLibraryStep): LessonPrimaryAction {
  if (practicePlace(state, step)?.view === "bridge") {
    const label = step.kind === "activity" && isHandsOn(step.content) ? "continue" : "start";
    return { action: "startPractice", busy: false, disabled: false, label };
  }

  const answer = state.answers[step.id];

  if (isReadStep(step)) {
    return {
      action: "continue",
      busy: false,
      disabled: awaitsDrawnPlay(state, step),
      label: getReadLabel(state, step),
    };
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
    disabled:
      !isAnswerReady(answer) ||
      (step.kind === "activity" &&
        step.content.practice !== undefined &&
        answer?.kind === "activity" &&
        !practiceReady(step.content, answer.answer)),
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

  // Where touching is the answer, touching again is the next try: there's nothing to press first.
  if (state.missedTry && step.kind === "activity" && answersOnTouch(step.content)) {
    return { ...CONTINUE, action: "check", disabled: true };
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
    (state.phase === "playing" && isReadStep(step) && !awaitsDrawnPlay(state, step))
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

  if (verdict === undefined || shown?.checked === false) {
    return "done";
  }

  if (verdict) {
    return "right";
  }

  const isPartRight =
    (shown?.score ?? 0) > 0 || (getFirstTaps(state, stepId)?.correctCount ?? 0) > 0;

  return isPartRight ? "almost" : "wrong";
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

export function getSegments(state: LessonPlayerState): TaskSegment[] {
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

function getScreenActions({
  startsAgain,
  state,
  step,
}: {
  startsAgain: boolean;
  state: LessonPlayerState;
  step: PlayableLibraryStep | null;
}): Pick<LessonScreen, "canGoBack" | "canGoForward" | "isLast" | "primary"> {
  if (state.phase === "map" && state.run.status !== "refused") {
    return { canGoBack: canGoBack(state), canGoForward: true, isLast: false, primary: CONTINUE };
  }

  const primary = step && getPrimaryAction(state, step);
  const turnsPage = primary?.action === "continue" && primary.label === "continue";
  const isOver = startsAgain && turnsPage && state.position === state.queue.length - 1;
  const isLast = isOver || endsInProduct(state, step);

  return {
    canGoBack: step ? canGoBack(state) : false,
    canGoForward: !isLast && canTurnForward(state, step),
    isLast,
    primary,
  };
}

/** An opener's idea was taught in its own lesson, so what follows it here explains another. */
function canExplainFirst(state: LessonPlayerState, step: PlayableLibraryStep): boolean {
  return (
    isQuestionStep(step) &&
    !practicePlace(state, step) &&
    !state.openerIds.includes(step.id) &&
    !state.answers[step.id] &&
    getExplanationsAfter(state).length > 0
  );
}

export function getLessonScreen(
  state: LessonPlayerState,
  /** The host has nothing after the lesson, which starts again from its last screen. */
  { startsAgain = false }: { startsAgain?: boolean } = {},
): LessonScreen {
  const step = isAtEnd(state) ? null : getCurrentStep(state);
  const isPlaying = state.phase === "playing" && state.run.status !== "refused";
  const actions = getScreenActions({ startsAgain, state, step });

  const segments = getSegments(state).map((segment) =>
    startsAgain && actions.isLast && segment === "current" ? "done" : segment,
  );

  return {
    canExplainFirst: isPlaying && step !== null && canExplainFirst(state, step),
    ...actions,
    canKnowThis:
      isPlaying &&
      !state.quickCheck &&
      step?.kind === "explanation" &&
      getQuickCheckQueue(state).length > 0,
    hyperdriveStreak:
      state.phase === "feedback" && step ? getHyperdriveStreak({ state, stepId: step.id }) : null,
    isStruggling: isStruggling(state),
    practice: step ? practicePlace(state, step) : undefined,
    progress: getProgress(getHeaderSegments(state, segments)),
    quickCheck: state.quickCheck ? { current: state.position, total: state.queue.length } : null,
    secondTry: !state.quickCheck && step !== null && state.queue.indexOf(step.id) < state.position,
    segments,
    step,
    unsentAnswer: hasUnsentAnswer(state, step),
  };
}
