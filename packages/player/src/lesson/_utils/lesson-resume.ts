import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { awaitsReturn, isAnswerableStep } from "@zoonk/core/lesson-player/lesson-run";
import { omitKeys, pickKeys } from "@zoonk/utils/records";
import { type LessonPlayerState } from "../lesson-player-state";
import { type LessonRunAnswers, type PlayableLibraryStep } from "../lesson-player-types";
import { finishScreens, isAtEnd } from "./lesson-end";
import { enterPosition } from "./lesson-flow";
import { restorePlace } from "./lesson-place";
import { fromRunAnswer } from "./lesson-results";
import { canSelfCorrect } from "./lesson-steps";
import { readSecondTurn, returnsAs } from "./missed-steps";

type ShownAnswer = { answer: LessonRunAnswers[number]; step: PlayableLibraryStep };

/** Tiles put right in place still leave the screen its return at the end. */
function isSettled(answer: LessonRunAnswers[number], earlier: LessonRunAnswers): boolean {
  const tries = earlier.filter((other) => other.stepId === answer.stepId);

  return (
    tries.some((other) => other.isCorrect) &&
    !awaitsReturn(
      tries.map((other) => ({
        answerKind: other.answer?.kind ?? null,
        isCorrect: other.isCorrect,
      })),
    )
  );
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
 * A held answer the run already has counts once. The server records nothing on a screen once a
 * right answer settles it, so a held answer behind one never counts.
 */
export function addHeldAnswers(
  answers: LessonRunAnswers,
  held: LessonRunAnswers,
): LessonRunAnswers {
  return [
    ...answers,
    ...held.filter(
      (answer, index) =>
        !isSaved(answer, answers) && !isSettled(answer, [...answers, ...held.slice(0, index)]),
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

function getOwedReturns({
  answers,
  queue,
  state: { steps, targetLanguage },
}: {
  answers: LessonRunAnswers;
  queue: string[];
  state: Pick<LessonPlayerState, "steps" | "targetLanguage">;
}): string[] {
  const turns = queue.flatMap((stepId) => {
    const step = steps[stepId];
    const tries = answers.filter((answer) => answer.stepId === stepId);
    return step ? [{ step, turn: readSecondTurn({ answers: tries, step, targetLanguage }) }] : [];
  });

  const listTurns = (state: "owed" | "played") =>
    turns.filter(({ turn }) => turn === state).map(({ step }) => step);

  const [owed, played] = [listTurns("owed"), listTurns("played")];

  return owed
    .filter((step, index) => !returnsAs(step, [...played, ...owed.slice(0, index)]))
    .map(({ id }) => id);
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
      (previous.kind === "activity" && previous.content.practice));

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
  const owed = getOwedReturns({ answers, queue, state });

  return {
    ...state,
    queue: [...queue, ...owed],
    retried: [...new Set([...getRetried(answers), ...owed])],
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

  const owed = getOwedReturns({ answers: saved, queue: [...new Set(kept)], state });
  const added = owed.filter((id) => kept.indexOf(id) === kept.lastIndexOf(id));
  const queue = [...kept, ...added];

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
          ...owed,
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

/** Tiles the learner missed and left before putting them right. */
function findUnfinishedFix(state: LessonPlayerState, answers: LessonRunAnswers): string | null {
  const last = answers.at(-1);
  const step = last && state.steps[last.stepId];

  const isUnfinished =
    last?.answer &&
    step &&
    state.queue.includes(step.id) &&
    !last.isCorrect &&
    (last.counted ?? last.result.checked) &&
    !last.result.disputed &&
    answers.filter((answer) => answer.stepId === step.id && !answer.result.disputed).length === 1 &&
    canSelfCorrect({ answer: last.answer, step });

  return isUnfinished ? step.id : null;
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

  const restored = restoreAnswers(state, known);
  const fixing = findUnfinishedFix(restored, known);

  const resumed = {
    ...restorePlace(
      requeueRetries(
        restored,
        known.filter((answer) => answer.stepId !== fixing),
      ),
      place,
    ),
    firstVerdicts: getRunVerdicts(known),
  };

  if (fixing) {
    return {
      ...enterPosition(
        { ...resumed, results: omitKeys(resumed.results, [fixing]) },
        resumed.queue.indexOf(fixing),
      ),
      missedTry: resumed.results[fixing] ?? null,
      selfCorrected: [fixing],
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
