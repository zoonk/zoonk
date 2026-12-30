import { mergeLessonPlaces } from "@zoonk/core/lesson-player/lesson-place";
import {
  type LessonPlace,
  practiceDraftSchema,
} from "@zoonk/core/lesson-player/lesson-place-contract";
import { isAnswerableStep } from "@zoonk/core/lesson-player/lesson-run";
import { answersOnTouch, isShownFirst } from "../../activities/_utils/hands-on-tools";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  getCurrentStep,
} from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { getDrawnPlay, isDrawnBoard } from "./drawn-steps";
import { revealGuess } from "./lesson-results";
import { isWritingStep } from "./lesson-steps";
import { fromSampleAnswer } from "./sample-answer";

function restoreMissing(
  state: LessonPlayerState,
  place: LessonPlace,
  results: LessonPlayerState["results"],
) {
  const missing = { ...state.missing };

  for (const { stepId, pictureReady } of place.missing) {
    const step = state.steps[stepId];

    if (step && isAnswerableStep(step) && !results[stepId] && state.queue.includes(stepId)) {
      missing[stepId] = pictureReady ? "pictureReady" : "answerNotSaved";
    }
  }

  return missing;
}

export function restorePlace(
  state: LessonPlayerState,
  place?: LessonPlace,
  inPlay?: string | null,
): LessonPlayerState {
  if (!place || !state.steps[place.stepId]) {
    return state;
  }

  const answers = { ...state.answers };
  const results = { ...state.results };
  const skipped = new Set(state.skippedWritingStepIds);
  const untouched = (id: string) => !state.actedOn.includes(id) && id !== inPlay && !results[id];

  for (const { stepId, optionId } of place.guesses) {
    const step = state.steps[stepId];
    const result = step && untouched(stepId) && revealGuess({ optionId, step });

    if (result) {
      results[stepId] = result;

      if (optionId !== null) {
        answers[stepId] = { kind: "hook", optionId };
      }
    }
  }

  for (const stepId of place.samples) {
    const step = state.steps[stepId];

    if (isWritingStep(step) && untouched(stepId)) {
      results[stepId] = fromSampleAnswer(step.content.sampleAnswer);
      skipped.add(stepId);
    }
  }

  const revealed = { ...state.revealed };
  const drawnDone = new Set(state.drawnDone);

  for (const { stepId, shown } of place.examples) {
    const step = state.steps[stepId];

    if (getDrawnPlay(step)) {
      drawnDone.add(stepId);
    }

    if (step?.kind === "workedExample" && untouched(stepId)) {
      revealed[stepId] = Math.max(
        revealed[stepId] ?? 1,
        Math.min(shown, step.content.steps.length),
      );
    }
  }

  return {
    ...state,
    answers,
    drawnDone: [...drawnDone],
    missing: restoreMissing(state, place, results),
    results,
    resumedPlace: place,
    revealed,
    skippedWritingStepIds: [...skipped],
  };
}

export function practicePlace(
  state: LessonPlayerState,
  step: PlayableLibraryStep,
  started = false,
): Required<Pick<LessonPlace, "view" | "round">> | undefined {
  if (step.kind !== "activity" || !step.content.practice || state.phase === "map") {
    return;
  }

  const round = state.queue.indexOf(step.id) === state.position ? 0 : 1;

  if (state.results[step.id]) {
    return { round, view: "debrief" };
  }

  const prior = state.localPlace ?? state.resumedPlace;

  const entered = prior?.stepId === step.id && prior.view !== "bridge" && prior.view !== undefined;

  const opensOnWork = started || entered || round > 0 || !isShownFirst(step.content, state.steps);
  return { round, view: opensOnWork ? "exercise" : "bridge" };
}

/** Every activity whose half-made work is kept: a practice, and the lesson's endings. */
function keepsWork(step: PlayableLibraryStep): boolean {
  return isDrawnBoard(step) || (step.kind === "activity" && Boolean(step.content.practice));
}

/** What the learner has been through on this screen before it lets them go on. */
function seenHere(state: LessonPlayerState, step: PlayableLibraryStep): LessonPlace["examples"] {
  if (step.kind === "workedExample") {
    return [{ shown: state.revealed[step.id] ?? 1, stepId: step.id }];
  }

  return state.drawnDone.includes(step.id) ? [{ shown: 1, stepId: step.id }] : [];
}

export function getScreenPlace(
  state: LessonPlayerState,
  step: PlayableLibraryStep,
  started: boolean,
): LessonPlace {
  const stepId = step.id;
  const answer = state.answers[stepId];
  const atMap = state.phase === "map";

  const practice =
    isDrawnBoard(step) && !atMap
      ? { round: 0, view: "exercise" as const }
      : practicePlace(state, step, started);

  const guess = step.kind === "hook" && state.results[stepId];
  const sample = state.skippedWritingStepIds.includes(stepId) && state.results[stepId];

  return {
    ...(state.queue.indexOf(stepId) !== state.position && { round: 1 }),
    ...practice,
    atMap,
    examples: seenHere(state, step),
    guesses: guess ? [{ optionId: answer?.kind === "hook" ? answer.optionId : null, stepId }] : [],
    missing: Object.entries(state.missing).map(([id, reason]) => ({
      pictureReady: reason === "pictureReady",
      stepId: id,
    })),
    samples: sample ? [stepId] : [],
    stepId: atMap ? (Object.keys(state.steps).at(-1) ?? stepId) : stepId,
  };
}

function changedPlace(
  before: LessonPlayerState,
  state: LessonPlayerState,
  step: PlayableLibraryStep,
  started: boolean,
) {
  const stepId = step.id;
  const atMap = state.phase === "map";

  const entered =
    getCurrentStep(before)?.id !== stepId || atMap || before.position !== state.position;

  const newlyRevealed = state.results[stepId] && !before.results[stepId];
  const guess = newlyRevealed && step.kind === "hook";
  const sample = newlyRevealed && state.skippedWritingStepIds.includes(stepId);
  const recovered = before.missing !== state.missing;

  const practice = step.kind === "activity" && step.content.practice && (started || newlyRevealed);

  return (
    practice ||
    entered ||
    guess ||
    sample ||
    recovered ||
    before.drawnDone !== state.drawnDone ||
    state.revealed[stepId] !== before.revealed[stepId]
  );
}

export function exerciseDraft(state: LessonPlayerState, stepId: string) {
  const place = state.localPlace ?? state.resumedPlace;
  const round = state.queue.indexOf(stepId) === state.position ? 0 : 1;

  return place?.stepId === stepId && place.view === "exercise" && (place.round ?? 0) === round
    ? place.draft
    : undefined;
}

export function replayDraft(state: LessonPlayerState, stepId: string) {
  const retry = (state.localPlace ?? state.resumedPlace)?.retry;
  const round = state.queue.indexOf(stepId) === state.position ? 0 : 1;
  return retry?.stepId === stepId && retry.round === round ? retry.draft : undefined;
}

export function rememberRetry(
  state: LessonPlayerState,
  action: Extract<LessonPlayerAction, { type: "retryEdited" | "practiceRetried" }>,
): LessonPlayerState {
  const step = getCurrentStep(state);

  if (!step || step.id !== action.stepId || state.quickCheck) {
    return state;
  }

  const place = state.localPlace ?? state.resumedPlace ?? getScreenPlace(state, step, true);
  const revision = (place.retry?.revision ?? 0) + 1;
  const round = state.queue.indexOf(step.id) === state.position ? 0 : 1;
  const retry = { revision, round, stepId: step.id };

  if (action.type === "practiceRetried") {
    return { ...state, localPlace: { ...place, retry }, placeWaits: false };
  }

  const { answer, shown, edit } = action;
  const previous = replayDraft(state, step.id);
  const selected = answer?.kind === "activity" ? answer.answer : null;

  const retained = edit && previous;

  const draft = practiceDraftSchema.safeParse({
    answer: retained ? retained.answer : selected,
    revision,
    shown: retained ? retained.shown : shown,
    work: edit ? { ...previous?.work, [edit.key]: edit.value } : (previous?.work ?? {}),
  });

  return draft.success
    ? {
        ...state,
        engaged: true,
        localPlace: { ...place, retry: { ...retry, draft: draft.data } },
        placeWaits: action.waits,
      }
    : state;
}

type Edit = Extract<LessonPlayerAction, { type: "practiceEdited" }>;

function withDraft(state: LessonPlayerState, place: LessonPlace, edit?: Edit): LessonPlace {
  if (place.view !== "exercise") {
    return place;
  }

  const prior = exerciseDraft(state, place.stepId);
  const selected = state.answers[place.stepId];
  const answer = selected?.kind === "activity" ? selected.answer : null;

  if (answer?.kind === "revealed") {
    return place;
  }

  const shown = state.revealed[place.stepId] ?? 0;
  const work = edit ? { ...prior?.work, [edit.key]: edit.value } : (prior?.work ?? {});

  const draft = practiceDraftSchema.safeParse({
    answer,
    revision: (prior?.revision ?? 0) + 1,
    shown,
    work,
  });

  return draft.success ? { ...place, draft: draft.data } : place;
}

export function restorePractice(state: LessonPlayerState) {
  const step = getCurrentStep(state);

  if (
    state.phase !== "playing" ||
    step?.kind !== "activity" ||
    !step.content.practice ||
    state.results[step.id]
  ) {
    return state;
  }

  const draft = exerciseDraft(state, step.id);

  if (!draft) {
    return state;
  }

  const restored = draft.shown ? markHelped(state, step.id, draft.shown) : state;

  // One touch is the whole answer there and was checked at once, so what's left of it is a miss.
  return draft.answer && !answersOnTouch(step.content)
    ? {
        ...restored,
        answers: {
          ...state.answers,
          [step.id]: { answer: draft.answer, kind: "activity" as const },
        },
      }
    : restored;
}

export function rememberPlace(
  before: LessonPlayerState,
  state: LessonPlayerState,
  started = false,
  edit?: Edit,
): LessonPlayerState {
  const step = getCurrentStep(state);

  if (
    !step ||
    state.quickCheck ||
    before.quickCheck ||
    state.phase === "completed" ||
    state.openerIds.includes(step.id)
  ) {
    return state;
  }

  const edited = keepsWork(step) && (edit || before.answers[step.id] !== state.answers[step.id]);

  if (!edited && !changedPlace(before, state, step, started)) {
    return state;
  }

  const next = withDraft(state, getScreenPlace(state, step, started), edit);
  const prior = state.localPlace ?? state.resumedPlace;

  const localPlace = mergeLessonPlaces({
    places: prior ? [prior, next] : [next],
    stepIds: Object.keys(state.steps),
  });

  return JSON.stringify(localPlace) === JSON.stringify(prior)
    ? state
    : { ...state, localPlace, placeWaits: edit?.waits };
}

export function markHelped(
  state: LessonPlayerState,
  stepId: string,
  shown?: number,
): LessonPlayerState {
  const helped = state.helped.includes(stepId)
    ? state
    : { ...state, helped: [...state.helped, stepId] };

  return shown ? { ...helped, revealed: { ...state.revealed, [stepId]: shown } } : helped;
}
