import { expect } from "vitest";
import { showAttemptInView } from "../_utils/lesson-attempts";
import { getHeaderSegments } from "../lesson-header-segments";
import { lessonPlayerReducer } from "../lesson-player-reducer";
import { getLessonScreen } from "../lesson-player-screen";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  createInitialState,
} from "../lesson-player-state";
import {
  type LessonRunAnswers,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";

/** What only the web's page does: another app's state never sees it, so its lesson goes on as it was. */
const PAGE_ONLY = new Set<LessonPlayerAction["type"]>([
  "allSaved",
  "engaged",
  "runStarting",
  "saveFailed",
]);

/** Each app draws a canvas anew its own way when saved answers or another script replace what it shows. */
const REDRAWS = new Set<LessonPlayerAction["type"]>([
  "runStarted",
  "stepsRewritten",
  "unsentPlaced",
]);

/** A practice's draft is kept differently in each app, whose own tests cover it. */
function hasPractice(steps: PlayableLibraryStep[]): boolean {
  return steps.some((step) => step.kind === "activity" && step.content.practice);
}

/** The apps place saved answers only as the lesson opens, before the learner can do anything. */
function isWebsAlone(state: LessonPlayerState, action: LessonPlayerAction): boolean {
  return action.type === "recordingStarted" || (action.type === "unsentPlaced" && state.engaged);
}

function toResult(result: LessonStepResult) {
  return {
    answerText: result.answerText,
    attemptId: result.attemptId ?? result.dispute?.takeId ?? null,
    checked: result.checked,
    correctAnswer: result.correctAnswer,
    disputed: result.disputed ?? false,
    feedback: result.feedback,
    isCorrect: result.isCorrect,
    savedMistake: result.savedMistake,
    score: result.score,
  };
}

/** What the learner sees after an action, in words every app can say. */
type Shown = Record<string, unknown>;

function toShownResult(result: LessonStepResult) {
  if (result.disputed) {
    return { disputed: true };
  }

  const { answerText, checked, correctAnswer, feedback, isCorrect, savedMistake } = result;
  return { answerText, checked, correctAnswer, feedback, isCorrect, savedMistake };
}

function toShown(state: LessonPlayerState): Shown {
  const screen = getLessonScreen(state);
  const inView = screen.step && showAttemptInView(state);
  const result = inView?.results[screen.step?.id ?? ""];

  return {
    answers: state.answers,
    canExplainFirst: screen.canExplainFirst,
    canGoBack: screen.canGoBack,
    canKnowThis: screen.canKnowThis,
    checkFailed: state.checkFailed,
    completion: state.completion && {
      status: state.completion.status,
      testedOut: state.completion.testedOut,
    },
    firstVerdicts: state.firstVerdicts,
    helped: Object.keys(state.steps).filter((id) => state.helped.includes(id)),
    hyperdriveStreak: screen.hyperdriveStreak,
    notice: state.notice,
    phase: state.phase,
    position: screen.step && state.position,
    queue: state.queue,
    quickCheck: state.quickCheck !== null,
    results: Object.fromEntries(
      Object.entries(state.results).map(([id, given]) => [id, toShownResult(given)]),
    ),
    revealed: state.revealed,
    reviewing: state.reviewing,
    screen: screen.step?.id ?? null,
    secondTry: screen.secondTry,
    segments: getHeaderSegments(state, screen.segments),
    shownAnswer: inView?.answers[screen.step?.id ?? ""] ?? null,
    shownResult: result ? toShownResult(result) : null,
    skippedWritingStepIds: state.skippedWritingStepIds,
    struggleOffer: screen.struggleOffer?.id ?? null,
    tryAgain: state.missedTry !== null,
    unavailableStepIds: state.unavailableStepIds.filter((id) => !state.queue.includes(id)),
  };
}

/** The web keeps each step of a take's dispute; what every app shows changes only once the server took the take back. */
function isTakenBack(state: LessonPlayerState, action: LessonPlayerAction): boolean {
  return (
    action.type === "disputeChanged" &&
    action.dispute?.status === "disputed" &&
    state.results[action.stepId]?.dispute?.takeId === action.takeId
  );
}

function isPageOnly(state: LessonPlayerState, action: LessonPlayerAction): boolean {
  return action.type === "disputeChanged"
    ? !isTakenBack(state, action)
    : PAGE_ONLY.has(action.type);
}

function toAnswers(answers: LessonRunAnswers) {
  return answers.map(({ result, ...answer }) => ({
    ...answer,
    result: toResult({ ...result, heard: null }),
  }));
}

function toAction(state: LessonPlayerState, action: LessonPlayerAction) {
  if (action.type === "disputeChanged") {
    return { stepId: action.stepId, type: "takeDisputed" };
  }

  if (action.type === "checkResolved") {
    return { ...action, result: toResult(action.result) };
  }

  if (action.type === "runResynced" || action.type === "unsentPlaced") {
    return { ...action, answers: toAnswers(action.answers) };
  }

  if (action.type === "runStarted") {
    return {
      ...action,
      answers: toAnswers(action.answers),
      held: toAnswers(action.held),
      keepsScreen: state.engaged,
      workedStepIds: state.actedOn,
    };
  }

  return action;
}

/** `restarted`: the screens whose canvas starts over with this action, where every app decides it alike. */
type Move = { action: unknown; after: Shown; from: number; restarted?: string[] };

type Lesson = {
  hasMap: boolean;
  moves: Move[];
  openers?: readonly PlayableLibraryStep[];
  opens: Shown;
  steps: PlayableLibraryStep[];
  targetLanguage?: string;
};

type Place = { index: number; lesson: Lesson; shown: Shown };

function changes(before: Shown, after: Shown): Shown {
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key]),
    ),
  );
}

function list(items: unknown[]): string {
  return items.map((item) => `  ${JSON.stringify(item)}`).join(",\n");
}

/** One screen or move a line, so a changed rule shows as the lines it changed. */
function toLines({ moves, steps, ...lesson }: Lesson & { title: string }): string {
  const rest = JSON.stringify(lesson).slice(0, -1);
  return `${rest},"steps":[\n${list(steps)}],"moves":[\n${list(moves)}]}`;
}

/**
 * Plays lessons through the web's reducer and keeps each as a scenario the Apple and Android apps
 * replay: the lesson's screens, each action with the state it acts on (`from`: 0 is the opened
 * lesson, then each move in turn), and what that action changed of what the learner sees.
 */
export function recordLessonScenarios() {
  const scenarios = new Map<string, Lesson[]>();
  const places = new WeakMap<LessonPlayerState, Place>();

  return {
    act(state: LessonPlayerState, action: LessonPlayerAction): LessonPlayerState {
      const next = lessonPlayerReducer(state, action);
      const place = places.get(state);

      if (!place || isWebsAlone(state, action)) {
        return next;
      }

      if (isPageOnly(state, action)) {
        places.set(next, place);
        return next;
      }

      const { index, lesson, shown } = place;
      const after = toShown(next);

      lesson.moves.push({
        action: toAction(state, action),
        after: changes(shown, after),
        from: index,
        ...(!REDRAWS.has(action.type) && {
          restarted: Object.keys(next.steps).filter((id) => next.rounds[id] !== state.rounds[id]),
        }),
      });

      if (next !== state) {
        places.set(next, { index: lesson.moves.length, lesson, shown: after });
      }

      return next;
    },

    open(lesson: Parameters<typeof createInitialState>[0]): LessonPlayerState {
      const state = createInitialState(lesson);

      if (hasPractice(lesson.steps)) {
        return state;
      }

      const shown = toShown(state);
      const title = expect.getState().currentTestName?.split(" > ").at(-1) ?? "";

      const opened: Lesson = {
        hasMap: lesson.hasMap,
        moves: [],
        ...(lesson.openers && { openers: lesson.openers }),
        opens: shown,
        steps: lesson.steps,
        ...(lesson.targetLanguage && { targetLanguage: lesson.targetLanguage }),
      };

      scenarios.set(title, [...(scenarios.get(title) ?? []), opened]);
      places.set(state, { index: 0, lesson: opened, shown });
      return state;
    },

    toJson(): string {
      const played = [...scenarios].flatMap(([title, lessons]) =>
        lessons.filter((lesson) => lesson.moves.length > 0).map((lesson) => ({ title, ...lesson })),
      );

      return `[\n${played.map((lesson) => toLines(lesson)).join(",\n")}\n]\n`;
    },
  };
}
