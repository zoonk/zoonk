import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { isAnswerableStep, isRetryStep, playedTurns } from "@zoonk/core/lesson-player/lesson-run";
import { type LessonPlayerState } from "../lesson-player-state";
import { type LessonRunAnswers, type PlayableLibraryStep } from "../lesson-player-types";
import { finishScreens, isAtEnd } from "./lesson-end";
import { enterPosition } from "./lesson-flow";
import { restorePlace } from "./lesson-place";
import { fromRunAnswer } from "./lesson-results";
import { canSelfCorrect } from "./lesson-steps";
import { omitKeys, pickKeys } from "./records";

type ShownAnswer = { answer: LessonRunAnswers[number]; step: PlayableLibraryStep };

function isAfterRightAnswer(answer: LessonRunAnswers[number], earlier: LessonRunAnswers): boolean {
  return earlier.some((other) => other.stepId === answer.stepId && other.isCorrect);
}

/** Saved, with only its reply lost. */
function isSaved(answer: LessonRunAnswers[number], saved: LessonRunAnswers): boolean {
  return saved.some(
    (other) =>
      other.stepId === answer.stepId &&
      JSON.stringify(other.answer) === JSON.stringify(answer.answer),
  );
}

/**
 * A held answer the run already has counts once. The server records nothing on a screen after its
 * right answer, so a held answer behind one never counts.
 */
export function addHeldAnswers(
  answers: LessonRunAnswers,
  held: LessonRunAnswers,
): LessonRunAnswers {
  return [
    ...answers,
    ...held.filter(
      (answer, index) =>
        !isSaved(answer, answers) &&
        !isAfterRightAnswer(answer, [...answers, ...held.slice(0, index)]),
    ),
  ];
}

/** A take the learner disputed is answered, but counts neither way: it sets no first verdict. */
export function getRunVerdicts(answers: LessonRunAnswers): Record<string, boolean> {
  const counted = answers.filter(
    (answer) => (answer.counted ?? answer.result.checked) && !answer.result.disputed,
  );

  return Object.fromEntries(
    counted
      .filter(
        (answer, index) => counted.findIndex((other) => other.stepId === answer.stepId) === index,
      )
      .map((answer) => [answer.stepId, answer.isCorrect]),
  );
}

function getMissedOnce({
  answers,
  queue,
  steps,
}: {
  answers: LessonRunAnswers;
  queue: string[];
  steps: LessonPlayerState["steps"];
}): string[] {
  return queue.filter((stepId) => {
    const step = steps[stepId];
    const tries = answers.filter((answer) => answer.stepId === stepId);

    return (
      step &&
      isRetryStep(step) &&
      tries.length === 1 &&
      (tries[0]?.counted ?? tries[0]?.result.checked) &&
      !tries[0].isCorrect &&
      !playedTurns(tries[0].answer) &&
      !(step.kind === "activity" && tries[0].result.isCorrect)
    );
  });
}

function getRetried(answers: LessonRunAnswers): string[] {
  const stepIds = answers
    .filter((answer) => !answer.result.disputed)
    .map((answer) => answer.stepId);

  return [...new Set(stepIds.filter((stepId, index) => stepIds.indexOf(stepId) !== index))];
}

function getResumePosition(state: LessonPlayerState, lessonLength: number): number {
  const { queue, steps, resumedPlace, results } = state;

  const isAnswerable = (id: string) => {
    const step = steps[id];
    return step !== undefined && isAnswerableStep(step);
  };

  const open = queue.findIndex(
    (id, index) => isAnswerable(id) && (index >= lessonLength || !results[id]),
  );

  const limit = open === -1 ? queue.length : open;

  const reached = resumedPlace ? queue.indexOf(resumedPlace.stepId) : -1;

  if (
    resumedPlace?.round === 1 ||
    Object.keys(state.missing).length > 0 ||
    (resumedPlace?.atMap && state.hasMap)
  ) {
    return limit;
  }

  const last = queue.slice(0, limit).findLastIndex((id) => isAnswerable(id));
  const previous = steps[queue[last] ?? ""];

  const keepFeedback =
    previous &&
    (state.skippedWritingStepIds.includes(previous.id) ||
      (previous.kind === "activity" &&
        previous.content.practice &&
        !playedTurns(state.answers[previous.id])));

  const afterScore = keepFeedback ? last : last + 1;
  return Math.min(limit, Math.max(reached, afterScore));
}

function getShownAnswers(state: LessonPlayerState, answers: LessonRunAnswers): ShownAnswer[] {
  const last = new Map(answers.map((answer) => [answer.stepId, answer]));

  return [...last.values()].flatMap((answer) => {
    const step = state.steps[answer.stepId];
    return step ? [{ answer, step }] : [];
  });
}

function getAnswerEntry({ answer }: ShownAnswer) {
  return answer.answer ? [[answer.stepId, answer.answer] as const] : [];
}

function restoreAnswers(state: LessonPlayerState, answers: LessonRunAnswers): LessonPlayerState {
  const shown = getShownAnswers(state, answers);

  return {
    ...state,
    answers: Object.fromEntries(shown.flatMap((item) => getAnswerEntry(item))),
    results: Object.fromEntries(shown.map((item) => [item.answer.stepId, fromRunAnswer(item)])),
  };
}

/** Only screens already showing a result take the fresher one, so a question started over stays so. */
export function refreshAnswers(
  state: LessonPlayerState,
  answers: LessonRunAnswers,
): LessonPlayerState {
  const restored = restoreAnswers(state, answers);
  const shown = Object.keys(state.results);

  return {
    ...state,
    answers: { ...state.answers, ...pickKeys(restored.answers, shown) },
    results: { ...state.results, ...pickKeys(restored.results, shown) },
  };
}

/** The queue may already hold retries; the answers decide them again. */
export function requeueRetries(
  state: LessonPlayerState,
  answers: LessonRunAnswers,
): LessonPlayerState {
  const queue = state.queue.filter((stepId, index) => state.queue.indexOf(stepId) === index);
  const missedOnce = getMissedOnce({ answers, queue, steps: state.steps });

  return {
    ...state,
    queue: [...queue, ...missedOnce],
    retried: [...getRetried(answers), ...missedOnce],
  };
}

function getLessonQueue(state: LessonPlayerState): { position: number; queue: string[] } {
  const { quickCheck } = state;

  return quickCheck
    ? { position: quickCheck.returnPosition, queue: quickCheck.returnQueue }
    : { position: state.position, queue: state.queue };
}

/**
 * Screens the learner worked on, and the one in play (a canvas can hold work it hasn't reported),
 * keep what they show; every other screen takes the run's answer, result and retry, with the learner
 * left where they are. First verdicts are the run's wherever it has one, since those are what it
 * counts.
 */
export function mergeUntouched(
  state: LessonPlayerState,
  answers: LessonRunAnswers,
  place?: LessonPlace,
): LessonPlayerState {
  const known = answers.filter((answer) => answer.stepId in state.steps);
  const inView = isAtEnd(state) ? null : (state.queue[state.position] ?? null);
  const inPlay = inView !== null && !(inView in state.results) ? inView : null;

  const replacesSample = (id: string) =>
    state.skippedWritingStepIds.includes(id) && known.some((answer) => answer.stepId === id);

  const untouched = Object.values(state.steps)
    .filter(
      (step) =>
        isAnswerableStep(step) &&
        (!state.actedOn.includes(step.id) || replacesSample(step.id)) &&
        step.id !== inPlay,
    )
    .map((step) => step.id);

  const saved = known.filter((answer) => untouched.includes(answer.stepId));
  const restored = restoreAnswers(state, saved);
  const lesson = getLessonQueue(state);

  const kept = lesson.queue.filter(
    (id, index) =>
      index <= lesson.position || !untouched.includes(id) || lesson.queue.indexOf(id) === index,
  );

  const missedOnce = getMissedOnce({
    answers: saved,
    queue: [...new Set(kept)],
    steps: state.steps,
  });

  const owed = missedOnce.filter((id) => kept.indexOf(id) === kept.lastIndexOf(id));
  const queue = [...kept, ...owed];

  const merged = restorePlace(
    {
      ...state,
      answers: { ...omitKeys(state.answers, untouched), ...restored.answers },
      firstVerdicts: { ...pickKeys(state.firstVerdicts, state.actedOn), ...getRunVerdicts(known) },
      queue: state.quickCheck ? state.queue : queue,
      quickCheck: state.quickCheck && { ...state.quickCheck, returnQueue: queue },
      results: { ...omitKeys(state.results, untouched), ...restored.results },
      retried: [
        ...new Set([
          ...state.retried.filter((id) => !untouched.includes(id)),
          ...getRetried(saved),
          ...missedOnce,
        ]),
      ],
      revealed: restored.revealed,
      skippedWritingStepIds: state.skippedWritingStepIds.filter((id) => !restored.results[id]),
    },
    place,
    inPlay,
  );

  const losesResult = inView !== null && inView !== inPlay && !(inView in merged.results);
  return losesResult ? enterPosition(merged, state.position) : merged;
}

function resumePracticeRetry(state: LessonPlayerState, answers: LessonRunAnswers, length: number) {
  const place = state.resumedPlace;

  const marked = place?.round === 1;
  const last = answers.at(-1)?.stepId;
  const id = marked ? place.stepId : last;

  if (place?.atMap || !id || (!marked && !getRetried(answers).includes(id))) {
    return;
  }

  const step = state.steps[id];

  if (step?.kind !== "activity" || !step.content.practice) {
    return;
  }

  const retry = state.queue.lastIndexOf(id);

  if (retry >= length) {
    return enterPosition(state, retry);
  }

  const tries = answers.filter((item) => item.stepId === id);
  const first = tries[0];

  if (!first || tries.length < 2 || last !== id) {
    return;
  }

  const queue = state.queue.toSpliced(length, 0, id);

  const firstAttempts = {
    ...state.firstAttempts,
    [id]: {
      answer: first.answer ?? undefined,
      result: fromRunAnswer({ answer: first, step }),
      round: 0,
    },
  };

  return enterPosition({ ...state, firstAttempts, queue }, length);
}

export function resumeLesson(
  state: LessonPlayerState,
  answers: LessonRunAnswers,
  place?: LessonPlace,
): LessonPlayerState {
  const known = answers.filter((answer) => answer.stepId in state.steps);

  if (known.length === 0 && (!place || !state.steps[place.stepId])) {
    return state;
  }

  const resumed = {
    ...restorePlace(requeueRetries(restoreAnswers(state, known), known), place),
    firstVerdicts: getRunVerdicts(known),
  };

  const last = known.at(-1);
  const step = last && resumed.steps[last.stepId];
  const index = last ? resumed.queue.indexOf(last.stepId) : -1;

  if (
    last?.answer &&
    step &&
    index >= 0 &&
    !last.isCorrect &&
    (last.counted ?? last.result.checked) &&
    !last.result.disputed &&
    !resumed.retried.includes(last.stepId) &&
    canSelfCorrect({ answer: last.answer, step })
  ) {
    return {
      ...enterPosition({ ...resumed, results: omitKeys(resumed.results, [step.id]) }, index),
      missedTry: resumed.results[step.id] ?? null,
      selfCorrected: [step.id],
    };
  }

  const position = getResumePosition(resumed, state.queue.length);

  const retry = resumePracticeRetry(resumed, known, state.queue.length);

  if (retry) {
    return retry;
  }

  if (position >= resumed.queue.length) {
    return finishScreens({ ...resumed, position: resumed.queue.length - 1 }, "ready");
  }

  return enterPosition(resumed, position);
}
