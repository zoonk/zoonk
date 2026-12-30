import { mergeLessonPlaces } from "@zoonk/core/lesson-player/lesson-place";
import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { isAnswerableStep } from "@zoonk/core/lesson-player/lesson-run";
import { isSameList } from "@zoonk/utils/same-list";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  createInitialState,
  getCurrentStep,
} from "../lesson-player-state";
import { type LessonPlayerAnswer, type LessonRunAnswers } from "../lesson-player-types";
import { isAtEnd, setCompletionStatus } from "./lesson-end";
import { enterPosition, skipSteps } from "./lesson-flow";
import { exerciseDraft } from "./lesson-place";
import {
  addHeldAnswers,
  getRunVerdicts,
  mergeUntouched,
  refreshAnswers,
  requeueRetries,
  resumeLesson,
} from "./lesson-resume";
import { restorePicturedSteps } from "./restore-pictured-steps";
import { undoSkip } from "./today-skips";

function isSameProgress(a: Record<string, boolean>, b: Record<string, boolean>): boolean {
  const entries = Object.entries(a);

  return (
    entries.length === Object.keys(b).length && entries.every(([id, value]) => b[id] === value)
  );
}

function resumeFrom(
  state: LessonPlayerState,
  answers: LessonRunAnswers,
  place?: LessonPlace,
): LessonPlayerState {
  const isOpener = (id: string) => state.openerIds.includes(id);

  // A lesson already under way goes on from its own screens.
  const isUnderWay =
    place !== undefined ||
    state.phase === "completed" ||
    answers.some((answer) => !isOpener(answer.stepId));

  const steps = Object.values(state.steps);

  const fresh = createInitialState({
    hasMap: state.hasMap,
    id: state.lessonId,
    openers: isUnderWay ? [] : steps.filter((step) => isOpener(step.id)),
    steps: steps.filter((step) => !isOpener(step.id)),
    targetLanguage: state.targetLanguage,
  });

  const undo = undoSkip(state);

  const { skippedWritingStepIds, unavailableStepIds } = undo?.lists ?? {
    skippedWritingStepIds: state.skippedWritingStepIds,
    unavailableStepIds: state.unavailableStepIds,
  };

  const skipped = skippedWritingStepIds.filter((id) => !state.results[id]);

  const available = {
    ...fresh,
    queue: fresh.queue.filter((id) => ![...unavailableStepIds, ...skipped].includes(id)),
  };

  if (available.queue.length === 0) {
    return state;
  }

  const resumedLesson = resumeLesson(available, answers, place);

  const resumed = {
    ...resumedLesson,
    actedOn: state.actedOn,
    drawnDone: [...new Set([...state.drawnDone, ...resumedLesson.drawnDone])],
    engaged: state.engaged,
    localPlace: state.localPlace,
    rounds: state.rounds,
    run: state.run,
    skippedWritingStepIds: [...skipped, ...resumedLesson.skippedWritingStepIds],
    unavailableStepIds,
    unsavedAnswers: state.unsavedAnswers,
  };

  return undo ? undo.redo(resumed) : resumed;
}

function showsSameAnswer({
  after,
  before,
  id,
}: {
  after: LessonPlayerState;
  before: LessonPlayerState;
  id: string;
}): boolean {
  return (
    id in before.results === id in after.results &&
    JSON.stringify(exerciseDraft(before, id)?.work) ===
      JSON.stringify(exerciseDraft(after, id)?.work) &&
    JSON.stringify(before.answers[id]) === JSON.stringify(after.answers[id])
  );
}

/** Screens whose renderers seed themselves from the answer start anew only when placing changes it. */
export function restartChanged(
  before: LessonPlayerState,
  after: LessonPlayerState,
): LessonPlayerState {
  const changed = Object.keys(after.steps).filter(
    (id) => after.rounds[id] === before.rounds[id] && !showsSameAnswer({ after, before, id }),
  );

  if (changed.length === 0) {
    return after;
  }

  const rounds = changed.map((id) => [id, (after.rounds[id] ?? 0) + 1] as const);
  return { ...after, rounds: { ...after.rounds, ...Object.fromEntries(rounds) } };
}

export function startRun(
  state: LessonPlayerState,
  action: Extract<LessonPlayerAction, { type: "runStarted" }>,
): LessonPlayerState {
  const startedAt = Date.parse(action.startedAt);

  const run = {
    carriedStepIds: action.answers
      .filter((answer) => Date.parse(answer.answeredAt) < startedAt)
      .map((answer) => answer.stepId),
    hyperdrive: action.hyperdrive,
    replay: action.replay,
    runId: action.runId,
    saved: action.saved,
    status: "started" as const,
  };

  const started = skipSteps({ ...state, run }, action.optionalStepIds ?? []);

  const answers = addHeldAnswers(action.answers, action.held).filter(
    (answer) => answer.stepId in state.steps,
  );

  if (state.engaged) {
    return mergeUntouched(started, answers, action.place);
  }

  if (
    answers.some((answer) => !answer.result.checked) ||
    state.missedTry ||
    action.place ||
    state.resumedPlace ||
    !isSameProgress(state.firstVerdicts, getRunVerdicts(answers))
  ) {
    return resumeFrom(started, answers, action.place);
  }

  return placeRetries(refreshAnswers(started, answers), answers);
}

/**
 * Answers that only change how often a screen was tried (a miss counted twice because its reply was
 * lost) change which checks come back at the end, not the screen the learner is on.
 */
function placeRetries(state: LessonPlayerState, answers: LessonRunAnswers): LessonPlayerState {
  const requeued = requeueRetries(state, answers);

  if (isSameList(requeued.queue, state.queue)) {
    return state;
  }

  const keepsScreen =
    !isAtEnd(state) && requeued.queue[state.position] === state.queue[state.position];

  return keepsScreen ? requeued : resumeFrom(state, answers);
}

export function placeUnsent(
  state: LessonPlayerState,
  action: Extract<LessonPlayerAction, { type: "unsentPlaced" }>,
): LessonPlayerState {
  if (action.ungraded) {
    return restoreUngraded(state, action.ungraded);
  }

  if (action.recovered) {
    if (state.engaged || state.run.status !== "idle") {
      return state;
    }

    const place = mergeLessonPlaces({
      places: state.resumedPlace ? [state.resumedPlace, ...action.recovered] : action.recovered,
      stepIds: Object.keys(state.steps),
    });

    return resumeFrom(state, action.answers, place);
  }

  return state.engaged
    ? mergeUntouched(state, action.answers, state.resumedPlace)
    : resumeFrom(state, action.answers, state.resumedPlace);
}

/** It counts as the learner's work on this visit, so the run that starts leaves it on its screen. */
function restoreUngraded(
  state: LessonPlayerState,
  { answer, stepId }: { answer: LessonPlayerAnswer; stepId: string },
): LessonPlayerState {
  if (state.engaged || state.phase !== "playing" || getCurrentStep(state)?.id !== stepId) {
    return state;
  }

  return {
    ...state,
    actedOn: [...state.actedOn, stepId],
    answers: { ...state.answers, [stepId]: answer },
    engaged: true,
  };
}

function getMissing({
  answers,
  leftOut,
  state,
}: {
  answers: LessonRunAnswers;
  leftOut: readonly string[];
  state: LessonPlayerState;
}): LessonPlayerState["missing"] {
  const answered = new Set(answers.map((answer) => answer.stepId));

  const ids = [...new Set(state.queue)].filter((id) => {
    const step = state.steps[id];

    return (
      step !== undefined &&
      isAnswerableStep(step) &&
      !answered.has(id) &&
      !state.skippedWritingStepIds.includes(id)
    );
  });

  return Object.fromEntries(
    ids.map((id) => [id, leftOut.includes(id) ? "pictureReady" : "answerNotSaved"]),
  );
}

export function resyncRun(
  state: LessonPlayerState,
  action: Extract<LessonPlayerAction, { type: "runResynced" }>,
): LessonPlayerState {
  if (state.phase !== "completed") {
    return state;
  }

  if (
    state.run.status === "started" &&
    action.runId !== undefined &&
    action.runId !== state.run.runId
  ) {
    return setCompletionStatus(state, "failed");
  }

  const optionalStepIds = action.optionalStepIds ?? [];
  const available = skipSteps(state, optionalStepIds);

  const pictures = (action.pictures ?? []).filter(
    (picture) => !optionalStepIds.includes(picture.stepId),
  );

  const place = mergeLessonPlaces({
    places: [action.place, state.resumedPlace, state.localPlace].filter(
      (item) => item !== undefined,
    ),
    stepIds: Object.keys(state.steps),
  });

  const resumed = resumeFrom(restorePicturedSteps(available, pictures), action.answers, place);

  const missing = getMissing({
    answers: action.answers,
    leftOut: available.unavailableStepIds,
    state: resumed,
  });

  const first = resumed.queue.findIndex((id) => id in missing);

  if (first === -1) {
    return setCompletionStatus(state, "failed");
  }

  return enterPosition({ ...resumed, completion: null, missing }, first);
}
