import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import {
  type OnboardingStep,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type HelpLimit } from "../../_components/help-limit-notice";
import { type OnboardingAnswer } from "../onboarding-actions";

/** An answer on its way to the server, in the order the learner gave it. */
export type QueuedAnswer = { id: number; input: OnboardingAnswer; step: OnboardingStep };

export type AnswerQueue = {
  answers: QueuedAnswer[];
  /** A save that didn't reach the server: nothing is sent until the learner tries again. */
  failed: boolean;
  /** Saves that failed in a row, so a retry that fails again reads differently. */
  failures: number;
  /** The latest answer to each question this visit, saved or not: a screen Back reopens shows it. */
  given: OnboardingAnswer[];
  nextId: number;
  /** Back on its question, holding the answers after it. */
  refused: (QueuedAnswer & { limit: HelpLimit | null }) | null;
  /** The answer out now; one at a time, the oldest first. */
  sending: number | null;
  /** An answer that decides what follows: its screen stays until it's saved. */
  waitingOn: number | null;
};

export type FlowState = {
  current: OnboardingStep;
  history: OnboardingStep[];
  queue: AnswerQueue;
  /** The server's last word: it still lists steps whose answers are on their way. */
  view: OnboardingView;
};

export const EMPTY_QUEUE: AnswerQueue = {
  answers: [],
  failed: false,
  failures: 0,
  given: [],
  nextId: 1,
  refused: null,
  sending: null,
  waitingOn: null,
};

/** These read the server, so they open on their loading state until every answer before them is saved. */
const GATES = new Set<OnboardingStep>(["placement", "plan"]);

function isGate(step: OnboardingStep): boolean {
  return GATES.has(step);
}

function isCovered({ answers, step }: { answers: readonly QueuedAnswer[]; step: OnboardingStep }) {
  return answers.some(
    (answer) =>
      answer.step === step || (answer.input.question === "skipProfile" && isProfileQuestion(step)),
  );
}

/** The first step the server still lists that no answer on its way covers. */
function findNextStep({
  answers,
  steps,
}: {
  answers: readonly QueuedAnswer[];
  steps: readonly OnboardingStep[];
}): OnboardingStep {
  return steps.find((step) => !isCovered({ answers, step })) ?? "plan";
}

/** The steps still ahead as the learner sees them: those whose answers are on their way are done. */
export function getStepsAhead(state: Pick<FlowState, "queue" | "view">): OnboardingStep[] {
  return state.view.steps.filter((step) => !isCovered({ answers: state.queue.answers, step }));
}

export function findGivenAnswer<Question extends OnboardingAnswer["question"]>(
  given: readonly OnboardingAnswer[],
  question: Question,
): Extract<OnboardingAnswer, { question: Question }> | null {
  return (
    given.find(
      (answer): answer is Extract<OnboardingAnswer, { question: Question }> =>
        answer.question === question,
    ) ?? null
  );
}

export function getShownCountry({ queue, view }: Pick<FlowState, "queue" | "view">) {
  const given = findGivenAnswer(queue.given, "contentCountry");

  if (!given) {
    return view.contentCountry;
  }

  const code = given.country;
  const name = code && new Intl.DisplayNames([view.goal.language], { type: "region" }).of(code);
  return { ...view.contentCountry, picked: code && name ? { code, name } : null };
}

/** Reaching a screen already in the history returns to it as it was, so Back skips the questions opened from it. */
function arrive({
  history,
  next,
}: {
  history: OnboardingStep[];
  next: OnboardingStep;
}): OnboardingStep[] {
  const seen = history.indexOf(next);
  return seen === -1 ? history : history.slice(0, seen);
}

/** A gate waits while any answer before it is on its way; a refusal holds them, so it shows itself. */
export function isWaitingForAnswers(state: Pick<FlowState, "current" | "queue">): boolean {
  return isGate(state.current) && state.queue.answers.length > 0 && !state.queue.refused;
}

/** The answer for the screen shown is the one taken; an unsent answer to the same step is replaced. */
function enqueue({
  input,
  queue,
  step,
}: {
  input: OnboardingAnswer;
  queue: AnswerQueue;
  step: OnboardingStep;
}): { id: number; queue: AnswerQueue } {
  const id = queue.nextId;
  const answer = { id, input, step };

  const kept = queue.answers.filter(
    (queued) => queued.step !== step || queued.id === queue.sending,
  );

  // A refused answer's new one goes first and lets the answers held behind it go.
  const answersRefused = queue.refused?.step === step;
  const answers = answersRefused ? [answer, ...kept] : [...kept, answer];

  return {
    id,
    queue: {
      ...queue,
      answers,
      failed: false,
      given: [...queue.given.filter((given) => given.question !== input.question), input],
      nextId: id + 1,
      refused: answersRefused ? null : queue.refused,
    },
  };
}

/**
 * The learner answered the screen shown. It moves on at once unless the answer decides what follows
 * (`waits`), whose screen stays until it's saved. An answer for a screen not shown is ignored, so two
 * presses on one screen answer it once.
 */
export function answerStep({
  input,
  state,
  step,
  waits = false,
}: {
  input: OnboardingAnswer;
  state: FlowState;
  step: OnboardingStep;
  waits?: boolean;
}): FlowState {
  if (state.current !== step) {
    return state;
  }

  const { answers, failed, waitingOn } = state.queue;

  if (
    waitingOn !== null &&
    !(failed && answers.some((answer) => answer.id === waitingOn && answer.step === step))
  ) {
    return state;
  }

  const { id, queue } = enqueue({ input, queue: state.queue, step });

  if (waits || waitingOn !== null) {
    return { ...state, queue: { ...queue, waitingOn: id } };
  }

  const next = findNextStep({ answers: queue.answers, steps: state.view.steps });

  return {
    ...state,
    current: next,
    history: arrive({ history: [...state.history, step], next }),
    queue,
  };
}

/** The oldest answer to send now, or null while one is out, a save failed or a refusal holds the rest. */
export function findAnswerToSend(queue: AnswerQueue): QueuedAnswer | null {
  if (queue.sending !== null || queue.failed) {
    return null;
  }

  // A refusal holds the answers after it, but not one the learner went Back to and waits on.
  if (queue.refused) {
    return queue.answers.find((queued) => queued.id === queue.waitingOn) ?? null;
  }

  return queue.answers[0] ?? null;
}

export function markSending({ id, state }: { id: number; state: FlowState }): FlowState {
  return { ...state, queue: { ...state.queue, sending: id } };
}

/**
 * The server stops listing a required question once it's answered, but one asked as required keeps
 * its frame when Back returns to it: Back only, no menu, no dashes.
 */
function keepAskedRequired({
  state,
  view,
}: {
  state: FlowState;
  view: OnboardingView;
}): OnboardingView {
  return { ...view, required: [...new Set([...state.view.required, ...view.required])] };
}

/**
 * A saved answer brings the server's view. The screen shown stays, except a waiting answer's, which
 * moves on now, and a gate's, which goes where the latest steps say once nothing is on its way.
 */
export function saveAnswer({
  id,
  state,
  view,
}: {
  id: number;
  state: FlowState;
  view: OnboardingView;
}): FlowState {
  const saved = state.queue.answers.find((answer) => answer.id === id);
  const answers = state.queue.answers.filter((answer) => answer.id !== id);
  const queue = { ...state.queue, answers, failures: 0, sending: null };

  if (state.view.goal.id !== view.goal.id) {
    return {
      current: findNextStep({ answers: [], steps: view.steps }),
      history: [],
      queue: { ...EMPTY_QUEUE, nextId: queue.nextId },
      view,
    };
  }

  const kept = keepAskedRequired({ state, view });

  if (saved && queue.waitingOn === id) {
    const next = findNextStep({ answers, steps: view.steps });

    return {
      current: next,
      history: arrive({ history: [...state.history, saved.step], next }),
      queue: { ...queue, waitingOn: null },
      view: kept,
    };
  }

  if (isGate(state.current) && answers.length === 0) {
    const next = findNextStep({ answers, steps: view.steps });

    return {
      ...state,
      current: next,
      history: arrive({ history: state.history, next }),
      queue,
      view: kept,
    };
  }

  return { ...state, queue, view: kept };
}

/**
 * A question the goal can't be planned without that came up while the learner waited on a gate
 * comes first: lesson 1 and the plan wait for it.
 */
export function askRequired({
  required,
  state,
}: {
  required: readonly OnboardingStep[];
  state: FlowState;
}): FlowState {
  const steps = [
    ...required.filter((step) => !state.view.steps.includes(step)),
    ...state.view.steps,
  ];

  const view = {
    ...state.view,
    required: [...new Set([...state.view.required, ...required])],
    steps,
  };

  if (!isGate(state.current)) {
    return { ...state, view };
  }

  const next = findNextStep({ answers: state.queue.answers, steps });
  return { ...state, current: next, history: arrive({ history: state.history, next }), view };
}

/** A save that didn't reach the server: everything stays, and nothing is sent until "Try again". */
export function failAnswer(state: FlowState): FlowState {
  return {
    ...state,
    queue: { ...state.queue, failed: true, failures: state.queue.failures + 1, sending: null },
  };
}

export function retryAnswers(state: FlowState): FlowState {
  return { ...state, queue: { ...state.queue, failed: false } };
}

/**
 * A refused answer leaves the queue and its question comes back; the answers after it wait until
 * that question is answered again.
 */
export function refuseAnswer({
  id,
  limit,
  state,
}: {
  id: number;
  limit: HelpLimit | null;
  state: FlowState;
}): FlowState {
  const refused = state.queue.answers.find((answer) => answer.id === id);

  if (!refused) {
    return state;
  }

  const queue: AnswerQueue = {
    ...state.queue,
    answers: state.queue.answers.filter((answer) => answer.id !== id),
    refused: { ...refused, limit },
    sending: null,
    waitingOn: null,
  };

  const back = state.history.indexOf(refused.step);

  return {
    ...state,
    current: refused.step,
    history: back === -1 ? state.history : state.history.slice(0, back),
    queue,
  };
}

/** A waiting answer whose save failed stops holding the screens once the learner leaves it. */
export function goBack(state: FlowState): FlowState {
  const { queue } = state;

  return {
    ...state,
    current: state.history.at(-1) ?? state.current,
    history: state.history.slice(0, -1),
    queue: queue.failed && queue.waitingOn !== null ? { ...queue, waitingOn: null } : queue,
  };
}

export const QUESTION_STEPS = [
  "contentCountry",
  "reason",
  "target",
  "targetDate",
  "examChoice",
  "level",
] as const;

const STEP_SCREENS = new Set<string>([...QUESTION_STEPS, "buddy", "placement"]);

function isStepScreen(step: unknown): step is OnboardingStep {
  return typeof step === "string" && STEP_SCREENS.has(step);
}

export function getAnsweredScreens(view: OnboardingView): OnboardingStep[] {
  const answered = view.goal.details.answered;
  return Array.isArray(answered) ? answered.filter((step) => isStepScreen(step)) : [];
}
