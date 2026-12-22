import { goBack } from "./_utils/lesson-back";
import { changeDispute, dropLeftTake } from "./_utils/lesson-disputes";
import { isAtEnd, leaveMap, setCompletionStatus } from "./_utils/lesson-end";
import {
  advance,
  continueReading,
  explainFirst,
  resolveCheck,
  skipSteps,
  startQuickCheck,
} from "./_utils/lesson-flow";
import { markHelped, rememberPlace, rememberRetry } from "./_utils/lesson-place";
import { replacePracticeResult } from "./_utils/lesson-results";
import { isReadStep } from "./_utils/lesson-steps";
import { rewriteSteps } from "./_utils/rewritten-steps";
import { placeUnsent, restartChanged, resyncRun, startRun } from "./_utils/run-placement";
import { restoreSkipped, skipSpeaking, skipWriting } from "./_utils/today-skips";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  getCurrentStep,
} from "./lesson-player-state";
import { type LessonStepResult } from "./lesson-player-types";

type ActionOf<TType extends LessonPlayerAction["type"]> = Extract<
  LessonPlayerAction,
  { type: TType }
>;

function selectAnswer(
  state: LessonPlayerState,
  action: ActionOf<"selectAnswer">,
): LessonPlayerState {
  if (state.phase !== "playing") {
    return state;
  }

  if (!action.answer) {
    return {
      ...state,
      answers: Object.fromEntries(
        Object.entries(state.answers).filter(([id]) => id !== action.stepId),
      ),
      checkFailed: false,
      checkIssue: null,
      failedTake: undefined,
      missedTry: null,
    };
  }

  return {
    ...state,
    answers: { ...state.answers, [action.stepId]: action.answer },
    missedTry: null,
  };
}

function continueFrom(state: LessonPlayerState): LessonPlayerState {
  const step = getCurrentStep(state);

  if (state.phase === "feedback") {
    return advance(state);
  }

  if (state.phase === "map") {
    return leaveMap(state);
  }

  if (state.phase === "playing" && step && isReadStep(step)) {
    return continueReading(state);
  }

  return state;
}

function navigate(state: LessonPlayerState, action: ActionOf<"navigate">): LessonPlayerState {
  if (action.direction === "prev") {
    return goBack(state);
  }

  return continueFrom(state);
}

/** The server's word on a saved miss goes to the attempt it answers, set aside by a retry or not. */
function settleSave(
  result: LessonStepResult | undefined,
  action: ActionOf<"checkConfirmed">,
): LessonStepResult | null {
  return result && result.attemptId === action.attemptId
    ? { ...result, savePending: false, savedMistake: action.savedMistake }
    : null;
}

function confirmCheck(
  state: LessonPlayerState,
  action: ActionOf<"checkConfirmed">,
): LessonPlayerState {
  const current = settleSave(state.results[action.stepId], action);
  const first = state.firstAttempts[action.stepId];
  const setAside = settleSave(first?.result, action);

  const refused = state.refusedSteps.includes(action.stepId);

  if (!current && !setAside && refused === Boolean(action.refused)) {
    return state;
  }

  return {
    ...state,
    firstAttempts:
      first && setAside
        ? { ...state.firstAttempts, [action.stepId]: { ...first, result: setAside } }
        : state.firstAttempts,
    refusedSteps: action.refused
      ? [...new Set([...state.refusedSteps, action.stepId])]
      : state.refusedSteps.filter((id) => id !== action.stepId),
    results: current ? { ...state.results, [action.stepId]: current } : state.results,
  };
}

function startChecking(state: LessonPlayerState): LessonPlayerState {
  return state.phase === "playing" && !state.missedTry
    ? { ...state, checkFailed: false, checkIssue: null, failedTake: undefined, phase: "checking" }
    : state;
}

function failCheck(state: LessonPlayerState, action: ActionOf<"checkFailed">): LessonPlayerState {
  if (state.phase !== "checking") {
    return state;
  }

  return {
    ...state,
    checkFailed: true,
    checkIssue: action.issue ?? null,
    failedTake: action.failedTake,
    phase: "playing",
  };
}

function completionSaved(
  state: LessonPlayerState,
  action: ActionOf<"completionSaved">,
): LessonPlayerState {
  return state.completion
    ? {
        ...state,
        completion: { ...state.completion, failures: 0, result: action.result, status: "saved" },
      }
    : state;
}

function recordVerdict(state: LessonPlayerState, action: ActionOf<"checkResolved">) {
  return isAtEnd(state) ? state : resolveCheck(state, action);
}

const SERVER_ACTION_TYPES = [
  "allSaved",
  "practiceDeferred",
  "practiceRetried",
  "completionFailed",
  "completionRetried",
  "completionSaved",
  "disputeChanged",
  "runRefused",
  "runResynced",
  "runStarted",
  "runStarting",
  "saveFailed",
  "stepsRewritten",
  "unsentPlaced",
] as const;

type ServerAction = ActionOf<(typeof SERVER_ACTION_TYPES)[number]>;

function isServerAction(action: LessonPlayerAction): action is ServerAction {
  return SERVER_ACTION_TYPES.some((type) => type === action.type);
}

function reduceServerAction(state: LessonPlayerState, action: ServerAction): LessonPlayerState {
  switch (action.type) {
    case "practiceDeferred":
      return state.phase === "checking"
        ? skipSteps({ ...state, phase: "playing" }, [action.stepId])
        : state;
    case "practiceRetried":
      return replacePracticeResult(rememberRetry(state, action), action);
    case "runStarting":
      return { ...state, run: { status: "starting" } };
    case "runStarted":
      return restartChanged(state, startRun(state, action));
    case "runResynced":
      return restartChanged(state, rememberPlace(state, resyncRun(state, action)));
    case "runRefused":
      return { ...state, run: { refusal: action.refusal, status: "refused" } };
    case "unsentPlaced":
      return restartChanged(state, placeUnsent(state, action));
    case "stepsRewritten":
      return rewriteSteps(state, action.steps);
    case "saveFailed":
      return state.unsavedAnswers ? state : { ...state, unsavedAnswers: true };
    case "allSaved":
      return state.unsavedAnswers ? { ...state, unsavedAnswers: false } : state;
    case "completionSaved":
      return completionSaved(state, action);
    case "completionFailed":
      return setCompletionStatus(state, "failed");
    case "completionRetried":
      return setCompletionStatus(state, "saving");
    case "disputeChanged":
      return changeDispute(state, action);
    default:
      return action satisfies never;
  }
}

const LEARNER_WORK = new Set<LessonPlayerAction["type"]>([
  "checkResolved",
  "checkStarted",
  "explainFirst",
  "hintShown",
  "knowThis",
  "practiceStarted",
  "selectAnswer",
  "skipRestored",
  "skipSpeaking",
  "skipWriting",
]);

function isLearnerWork(action: LessonPlayerAction): boolean {
  return LEARNER_WORK.has(action.type) && !("opening" in action && action.opening);
}

function markActedOn({
  action,
  next,
  state,
}: {
  action: LessonPlayerAction;
  next: LessonPlayerState;
  state: LessonPlayerState;
}): LessonPlayerState {
  const stepId = ("stepId" in action ? action.stepId : undefined) ?? getCurrentStep(state)?.id;

  if (!stepId || next.actedOn.includes(stepId)) {
    return next;
  }

  return { ...next, actedOn: [...next.actedOn, stepId] };
}

function reduceLearnerAction(
  state: LessonPlayerState,
  action: Exclude<
    LessonPlayerAction,
    ServerAction | { type: "engaged" | "practiceEdited" | "retryEdited" }
  >,
): LessonPlayerState {
  switch (action.type) {
    case "selectAnswer":
      return selectAnswer(state, action);
    case "practiceStarted":
      return { ...state, stepStartedAt: Date.now() };
    case "continue":
      return dropLeftTake(state, continueFrom(state));
    case "skipWriting":
      return skipWriting(state, action);
    case "skipSpeaking":
      return skipSpeaking(state, action);
    case "skipRestored":
      return restoreSkipped(state);
    case "skipSteps":
      return skipSteps(state, action.stepIds);
    case "navigate":
      return dropLeftTake(state, navigate(state, action));
    case "explainFirst":
      return explainFirst(state);
    case "hintShown":
      return markHelped(state, action.stepId, action.shown);
    case "knowThis":
      return startQuickCheck(state);
    case "checkStarted":
      return startChecking(state);
    case "tryAgain":
      return state.missedTry ? { ...state, missedTry: null } : state;
    case "recordingStarted":
      return state.checkFailed
        ? { ...state, checkFailed: false, checkIssue: null, failedTake: undefined }
        : state;
    case "checkResolved":
      return recordVerdict(state, action);
    case "checkFailed":
      return failCheck(state, action);
    case "checkConfirmed":
      return confirmCheck(state, action);
    default:
      return action satisfies never;
  }
}

export function lessonPlayerReducer(
  state: LessonPlayerState,
  action: LessonPlayerAction,
): LessonPlayerState {
  if (isServerAction(action)) {
    return reduceServerAction(state, action);
  }

  if (action.type === "retryEdited") {
    return rememberRetry(state, action);
  }

  if (action.type === "practiceEdited") {
    if (state.phase !== "playing" || getCurrentStep(state)?.id !== action.stepId) {
      return state;
    }

    const changed = markActedOn({ action, next: { ...state, engaged: true }, state });
    return rememberPlace(state, changed, false, action);
  }

  if (action.type === "engaged") {
    return state.engaged ? state : { ...state, engaged: true };
  }

  const next = reduceLearnerAction(state, action);

  if (next === state) {
    return next;
  }

  if (!isLearnerWork(action) && action.type !== "continue" && action.type !== "navigate") {
    return next;
  }

  const engaged = next.engaged ? next : { ...next, engaged: true };
  const changed = isLearnerWork(action) ? markActedOn({ action, next: engaged, state }) : engaged;

  return action.type === "navigate" && action.direction === "prev"
    ? changed
    : rememberPlace(state, changed, action.type === "practiceStarted");
}
