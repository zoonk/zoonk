import { mergeLessonPlaces } from "@zoonk/core/lesson-player/lesson-place";
import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { isAnswerableStep } from "@zoonk/core/lesson-player/lesson-run";
import { walkChallenge } from "@zoonk/core/library/challenges/challenge-graph";
import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { getChallengeScreen, getConfirmedScreen } from "./challenge-progress";
import { revealGuess } from "./lesson-results";
import { fromSampleAnswer } from "./sample-answer";
import { isWritingStep } from "./today-skips";

function restoreStages({
  answers,
  place,
  state,
  untouched,
}: {
  answers: LessonPlayerState["answers"];
  place: LessonPlace;
  state: LessonPlayerState;
  untouched: (id: string) => boolean;
}) {
  const revealed = { ...state.revealed };

  for (const { stepId, choiceIds } of place.challenges) {
    const step = state.steps[stepId];

    if (
      step?.kind === "challenge" &&
      untouched(stepId) &&
      walkChallenge(step.content, choiceIds).status !== "invalid"
    ) {
      revealed[stepId] = getConfirmedScreen(choiceIds.length);

      if (choiceIds.length > 0) {
        answers[stepId] = { choiceIds, kind: "challenge" };
      }
    }
  }

  for (const { stepId, shown } of place.examples) {
    const step = state.steps[stepId];

    if (step?.kind === "workedExample" && untouched(stepId)) {
      revealed[stepId] = Math.max(
        revealed[stepId] ?? 1,
        Math.min(shown, step.content.steps.length),
      );
    }
  }

  return { answers, revealed };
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
  const missing = { ...state.missing };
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

  for (const { stepId, pictureReady } of place.missing) {
    const step = state.steps[stepId];

    if (step && isAnswerableStep(step) && !results[stepId] && state.queue.includes(stepId)) {
      missing[stepId] = pictureReady ? "pictureReady" : "answerNotSaved";
    }
  }

  return {
    ...state,
    ...restoreStages({ answers, place, state, untouched }),
    missing,
    results,
    resumedPlace: place,
    skippedWritingStepIds: [...skipped],
  };
}

function getScreenPlace(state: LessonPlayerState, step: PlayableLibraryStep): LessonPlace {
  const stepId = step.id;
  const answer = state.answers[stepId];
  const shown = state.revealed[stepId];
  const atMap = state.phase === "map";
  const guess = step.kind === "hook" && state.results[stepId];
  const sample = state.skippedWritingStepIds.includes(stepId) && state.results[stepId];

  const path =
    step.kind === "challenge" && shown
      ? getChallengeScreen({ answer, reached: shown, step })
      : null;

  return {
    atMap,
    challenges: path ? [{ choiceIds: path.confirmed, stepId }] : [],
    examples: step.kind === "workedExample" ? [{ shown: shown ?? 1, stepId }] : [],
    guesses: guess ? [{ optionId: answer?.kind === "hook" ? answer.optionId : null, stepId }] : [],
    missing: Object.entries(state.missing).map(([id, reason]) => ({
      pictureReady: reason === "pictureReady",
      stepId: id,
    })),
    samples: sample ? [stepId] : [],
    stepId: atMap ? (Object.keys(state.steps).at(-1) ?? stepId) : stepId,
  };
}

/** Only the mark made on this screen is new. Back, a quick check and a retry never move the saved place. */
export function rememberPlace(
  before: LessonPlayerState,
  state: LessonPlayerState,
): LessonPlayerState {
  const step = getCurrentStep(state);
  const atMap = state.phase === "map";

  if (
    !step ||
    state.quickCheck ||
    before.quickCheck ||
    state.phase === "completed" ||
    (!atMap && state.queue.indexOf(step.id) !== state.position)
  ) {
    return state;
  }

  const stepId = step.id;
  const shown = state.revealed[stepId];
  const entered = getCurrentStep(before)?.id !== stepId || atMap;
  const newlyRevealed = state.results[stepId] && !before.results[stepId];
  const guess = newlyRevealed && step.kind === "hook";
  const sample = newlyRevealed && state.skippedWritingStepIds.includes(stepId);
  const recovered = before.missing !== state.missing;

  if (!entered && !guess && !sample && !recovered && shown === before.revealed[stepId]) {
    return state;
  }

  const next = getScreenPlace(state, step);
  const prior = state.localPlace ?? state.resumedPlace;

  const localPlace = mergeLessonPlaces({
    places: prior ? [prior, next] : [next],
    stepIds: Object.keys(state.steps),
  });

  return JSON.stringify(localPlace) === JSON.stringify(prior) ? state : { ...state, localPlace };
}
