import { isAnswerableStep } from "@zoonk/core/lesson-player/lesson-run";
import { isHeardStep } from "../heard/heard-step";
import { omitKeys } from "@zoonk/utils/records";
import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { type LessonStepResult, type PlayableLibraryStep } from "../lesson-player-types";
import { getFirstTaps, isDrawnDone } from "./drawn-steps";
import { hasAttemptAt } from "./lesson-attempts";
import { finishScreens, isAtEnd } from "./lesson-end";
import { restorePractice } from "./lesson-place";
import {
  canSelfCorrect,
  getExplanationsAfter,
  getQuickCheckQueue,
  isQuestionStep,
} from "./lesson-steps";
import { comesBack, returnsAs } from "./missed-steps";

function startOver(state: LessonPlayerState, ids: readonly string[]): LessonPlayerState {
  const rounds = ids.map((id) => [id, (state.rounds[id] ?? 0) + 1] as const);

  const attempts = ids.flatMap((id) => {
    const result = state.results[id];
    const round = state.rounds[id] ?? 0;
    const isFirst = result && !(id in state.firstAttempts);
    return isFirst ? [[id, { answer: state.answers[id], result, round }] as const] : [];
  });

  return {
    ...state,
    answers: omitKeys(state.answers, ids),
    firstAttempts: { ...state.firstAttempts, ...Object.fromEntries(attempts) },
    helped: state.helped.filter((id) => !ids.includes(id)),
    results: omitKeys(state.results, ids),
    revealed: omitKeys(state.revealed, ids),
    rounds: { ...state.rounds, ...Object.fromEntries(rounds) },
    selfCorrected: state.selfCorrected.filter((id) => !ids.includes(id)),
  };
}

/** The missed screens still waiting to be asked again. */
function getReturnsAhead(state: LessonPlayerState) {
  return state.retried
    .filter((id) => state.queue.lastIndexOf(id) > state.position)
    .map((id) => state.steps[id]);
}

function isLaterCopy(state: LessonPlayerState, position: number): boolean {
  return state.queue.indexOf(state.queue[position] ?? "") < position;
}

/** A retry starts over once, when the learner first reaches it, so Previous and Next only revisit it. */
function startsOver(state: LessonPlayerState, position: number): boolean {
  const id = state.queue[position] ?? "";
  const isFirstRetry = isLaterCopy(state, position) && !(id in state.firstAttempts);
  return id in state.results && (state.quickCheck !== null || isFirstRetry);
}

function getEntryNotice(state: LessonPlayerState, id: string): LessonPlayerState["notice"] {
  return id in state.firstVerdicts ? null : (state.missing[id] ?? null);
}

export function showPosition(state: LessonPlayerState, position: number): LessonPlayerState {
  const id = state.queue[position] ?? "";
  const answered = hasAttemptAt(state, position);
  const reviewing = answered || isDrawnDone(state, id);

  return {
    ...state,
    checkFailed: false,
    checkIssue: null,
    enteredByContinue: false,
    failedTake: undefined,
    missedTry: null,
    notice: reviewing ? null : getEntryNotice(state, id),
    passed: state.quickCheck
      ? state.passed
      : [...new Set([...state.passed, ...state.queue.slice(0, position)])],
    phase: answered ? "feedback" : "playing",
    position,
    reviewing,
    stepStartedAt: Date.now(),
  };
}

export function enterPosition(state: LessonPlayerState, position: number): LessonPlayerState {
  const id = state.queue[position] ?? "";

  const entered = showPosition(
    startsOver(state, position) ? startOver(state, [id]) : state,
    position,
  );

  return restorePractice(entered);
}

function leaveQuickCheck(state: LessonPlayerState): LessonPlayerState {
  const { quickCheck } = state;

  if (!quickCheck) {
    return state;
  }

  const answered = state.queue.slice(0, state.position + 1).filter((id) => state.results[id]);
  const passed = new Set(answered.filter((id) => state.results[id]?.isCorrect));
  const missed = answered.filter((id) => !passed.has(id));

  const rest = quickCheck.returnQueue.filter(
    (id, index) => index <= quickCheck.returnPosition || (!passed.has(id) && !missed.includes(id)),
  );

  const left = {
    ...state,
    queue: [...rest, ...missed],
    quickCheck: null,
    retried: [...new Set([...state.retried, ...missed])],
  };

  return enterPosition(startOver(left, missed), quickCheck.returnPosition);
}

function isStillNeeded(state: LessonPlayerState, position: number): boolean {
  const id = state.queue[position] ?? "";
  const step = state.steps[id];
  const isOpen = step !== undefined && isAnswerableStep(step) && !(id in state.results);

  return isOpen || isLaterCopy(state, position);
}

/**
 * Once a finished lesson comes back incomplete, Continue stops only at what the run still needs,
 * except through "I know this", whose every check counts.
 */
export function continueStopsAt(state: LessonPlayerState, position: number): boolean {
  return (
    state.quickCheck !== null ||
    Object.keys(state.missing).length === 0 ||
    isStillNeeded(state, position)
  );
}

function getNextPosition(state: LessonPlayerState): number {
  const next = state.queue.findIndex(
    (_, index) => index > state.position && continueStopsAt(state, index),
  );

  return next === -1 ? state.queue.length : next;
}

export function advance(state: LessonPlayerState): LessonPlayerState {
  if (state.quickCheck?.missed) {
    return leaveQuickCheck(state);
  }

  const queue = state.queue.filter(
    (id, index) => index <= state.position || !state.unavailableStepIds.includes(id),
  );

  const available = queue.length === state.queue.length ? state : { ...state, queue };
  const next = getNextPosition(available);

  if (next >= queue.length) {
    return finishScreens(available);
  }

  return { ...enterPosition(available, next), enteredByContinue: true };
}

export function leaveOutAhead(
  state: LessonPlayerState,
  isLeftOut: (stepId: string) => boolean,
  completionStatus: "ready" | "saving",
): LessonPlayerState {
  if (isAtEnd(state)) {
    return state;
  }

  const start = state.position + (state.phase === "playing" ? 0 : 1);
  const ahead = state.queue.slice(start).filter((id) => !isLeftOut(id));

  if (ahead.length === state.queue.length - start) {
    return state;
  }

  const next = { ...state, queue: [...state.queue.slice(0, start), ...ahead] };

  if (next.queue[state.position] === state.queue[state.position]) {
    return next;
  }

  return state.position >= next.queue.length
    ? finishScreens(next, completionStatus)
    : enterPosition(next, state.position);
}

export function skipSteps(
  state: LessonPlayerState,
  stepIds: readonly string[],
  completionStatus: "ready" | "saving" = "ready",
): LessonPlayerState {
  const added = stepIds.filter((id) => id in state.steps && !state.unavailableStepIds.includes(id));

  if (added.length === 0) {
    return state;
  }

  const unavailableStepIds = [...state.unavailableStepIds, ...new Set(added)];
  const isLeftOut = (id: string) => unavailableStepIds.includes(id);

  const quickCheck = state.quickCheck && {
    ...state.quickCheck,
    returnPosition: state.quickCheck.returnQueue
      .slice(0, state.quickCheck.returnPosition)
      .filter((id) => !isLeftOut(id)).length,
    returnQueue: state.quickCheck.returnQueue.filter((id) => !isLeftOut(id)),
  };

  return leaveOutAhead({ ...state, quickCheck, unavailableStepIds }, isLeftOut, completionStatus);
}

export function continueReading(state: LessonPlayerState): LessonPlayerState {
  const step = getCurrentStep(state);

  if (step?.kind !== "workedExample") {
    return advance(state);
  }

  const shown = state.revealed[step.id] ?? 1;

  if (shown >= step.content.steps.length) {
    return advance(state);
  }

  return { ...state, revealed: { ...state.revealed, [step.id]: shown + 1 } };
}

function offerSelfCorrection({
  isFirst,
  result,
  state,
  stepId,
}: {
  isFirst: boolean;
  result: LessonStepResult;
  state: LessonPlayerState;
  stepId: string;
}): LessonPlayerState {
  return {
    ...state,
    checkFailed: false,
    failedTake: undefined,
    firstVerdicts: isFirst ? { ...state.firstVerdicts, [stepId]: false } : state.firstVerdicts,
    missedTry: result,
    phase: "playing",
    selfCorrected: [...state.selfCorrected, stepId],
  };
}

function getMisses({
  counts,
  isCorrect,
  state,
  step,
}: {
  counts: boolean;
  isCorrect: boolean;
  state: LessonPlayerState;
  step: PlayableLibraryStep | undefined;
}): LessonPlayerState["misses"] {
  if (!counts || !step || state.openerIds.includes(step.id)) {
    return state.misses;
  }

  if (isCorrect) {
    return [];
  }

  const miss = { skillId: step.skillId, stepId: step.id };
  // A drawn board asks about several situations, each one a question of its own.
  const missed = getFirstTaps(state, step.id)?.incorrectCount ?? 1;
  return [...state.misses, ...Array.from({ length: missed }, () => miss)];
}

export function resolveCheck(
  state: LessonPlayerState,
  { counts, result, stepId }: { counts: boolean; result: LessonStepResult; stepId: string },
): LessonPlayerState {
  const step = state.steps[stepId];
  const isFirst = counts && !(stepId in state.firstVerdicts);
  const isMiss = counts && !result.isCorrect;

  if (
    isMiss &&
    step &&
    canSelfCorrect({ answer: state.answers[stepId], step }) &&
    !state.quickCheck &&
    !state.selfCorrected.includes(stepId)
  ) {
    const misses = getMisses({ counts, isCorrect: false, state, step });
    return offerSelfCorrection({ isFirst, result, state: { ...state, misses }, stepId });
  }

  // Tiles put right in place were still missed. A child who only hears the question is done once it's right.
  const wasMissed = isMiss || (state.selfCorrected.includes(stepId) && !isHeardStep(step));

  const willRetry =
    wasMissed &&
    !state.quickCheck &&
    step &&
    comesBack({ answer: state.answers[stepId], step, targetLanguage: state.targetLanguage }) &&
    ![...state.retried, ...state.unavailableStepIds].includes(stepId) &&
    !returnsAs(step, getReturnsAhead(state));

  return {
    ...state,
    checkFailed: false,
    failedTake: undefined,
    firstVerdicts: isFirst
      ? { ...state.firstVerdicts, [stepId]: result.isCorrect }
      : state.firstVerdicts,
    missedTry: null,
    misses: getMisses({ counts, isCorrect: result.isCorrect, state, step }),
    phase: "feedback",
    queue: willRetry ? [...state.queue, stepId] : state.queue,
    quickCheck:
      state.quickCheck && isMiss ? { ...state.quickCheck, missed: true } : state.quickCheck,
    results: { ...state.results, [stepId]: result },
    retried: willRetry ? [...state.retried, stepId] : state.retried,
  };
}

export function explainFirst(state: LessonPlayerState): LessonPlayerState {
  const step = getCurrentStep(state);

  if (state.phase !== "playing" || !step || !isQuestionStep(step)) {
    return state;
  }

  const ids = getExplanationsAfter(state);

  if (ids.length === 0) {
    return state;
  }

  const before = state.queue.slice(0, state.position);
  const rest = state.queue.slice(state.position).filter((id) => !ids.includes(id));

  return {
    ...state,
    helped: [...state.helped, step.id],
    queue: [...before, ...ids, ...rest],
    stepStartedAt: Date.now(),
  };
}

export function startQuickCheck(state: LessonPlayerState): LessonPlayerState {
  const queue = getQuickCheckQueue(state);

  if (state.phase !== "playing" || state.quickCheck || queue.length === 0) {
    return state;
  }

  return enterPosition(
    {
      ...state,
      queue,
      quickCheck: { missed: false, returnPosition: state.position, returnQueue: state.queue },
    },
    0,
  );
}
