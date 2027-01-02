import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type LessonPicture } from "@zoonk/core/lesson-player/playable-lesson";
import { type HelpLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type SpokenDispute } from "@zoonk/learn/speech/spoken-dispute";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonPlayerCompletionState,
  type LessonRunAnswers,
  type LessonRunHyperdrive,
  type LessonRunRefusal,
  type LessonStepResult,
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "./lesson-player-types";

/** `map`: every screen is done and the lesson map shows, before the lesson is saved. */
type LessonPlayerPhase = "checking" | "completed" | "feedback" | "map" | "playing";

type FailedTake = Parameters<NonNullable<LessonPlayerAdapters["gradeSpokenAnswer"]>>[0];

type CheckIssue = HelpLimit | { status: "missedStart" } | { status: "noSpeech" };

type LessonPlayerRun =
  | { refusal: LessonRunRefusal; status: "refused" }
  | {
      carriedStepIds: string[];
      hyperdrive: LessonRunHyperdrive;
      replay: boolean;
      runId: string;
      saved: boolean;
      status: "started";
    }
  /** The start didn't get through. The lesson plays on, and the next answer or Continue sends it again. */
  | { status: "failed" }
  | { status: "idle" }
  | { status: "starting" };

type QuickCheck = { missed: boolean; returnPosition: number; returnQueue: string[] };

type LessonAttempt = {
  answer: LessonPlayerAnswer | undefined;
  result: LessonStepResult;
  round: number;
};

type MissingReason = "answerNotSaved" | "pictureReady";

/** "Turn back on" undoes the skip the notice names while the learner is still on that screen. */
type SkipNotice = "speakingSkipped" | "writingSkipped";

export function isSkipNotice(notice: LessonPlayerState["notice"]): notice is SkipNotice {
  return notice === "speakingSkipped" || notice === "writingSkipped";
}

export type LessonPlayerState = {
  /**
   * The screens the learner worked on in this page, never set by restoring: a late run start leaves
   * them, and where the learner is, as they were.
   */
  actedOn: string[];
  answers: Record<string, LessonPlayerAnswer>;
  checkFailed: boolean;
  failedTake?: FailedTake;
  checkIssue: CheckIssue | null;
  completion:
    | LessonPlayerCompletionState
    | { failures: number; result: null; status: "ready"; testedOut: boolean }
    | null;
  /** The learner pressed or typed in the player on this page, so a late run start leaves them where they are. */
  engaged: boolean;
  /** The drawn screens whose play was watched to its end, or whose try worked. */
  drawnDone: string[];
  enteredByContinue: boolean;
  /** A question's attempt from before its retry started over, which its earlier copy still shows. */
  firstAttempts: Record<string, LessonAttempt>;
  firstVerdicts: Record<string, boolean>;
  hasMap: boolean;
  helped: string[];
  lessonId: string;
  localPlace?: LessonPlace;
  /** More edits follow `localPlace` in a row, so the server can get the latest a little later. */
  placeWaits?: boolean;
  resumedPlace?: LessonPlace;
  /**
   * The first miss on a question the learner fixes themselves, while its verdict shows: its tiles
   * are marked and the answer stays hidden until "Try again". Also each try on a tool that didn't
   * work, which nothing else remembers.
   */
  missedTry: LessonStepResult | null;
  misses: { skillId: string | null; stepId: string }[];
  /** The screens a finished lesson came back to because the run still needs them. */
  missing: Record<string, MissingReason>;
  notice: MissingReason | SkipNotice | null;
  /**
   * The screens of earlier lessons this one opens with. The learner plays them like any other, and
   * they count for nothing here: no score, streak, place or progress.
   */
  openerIds: string[];
  /** The lesson's screens before the furthest one shown, which stay finished when Previous goes back over them. */
  passed: string[];
  phase: LessonPlayerPhase;
  position: number;
  queue: string[];
  quickCheck: QuickCheck | null;
  results: Record<string, LessonStepResult>;
  retried: string[];
  revealed: Record<string, number>;
  /**
   * Moves on wherever a screen starts over (its answer cleared) or a fresher saved answer replaces
   * the one it shows, so the stage makes it anew; until then the screen keeps what the learner did
   * on it, even while another screen shows.
   */
  rounds: Record<string, number>;
  run: LessonPlayerRun;
  reviewing: boolean;
  selfCorrected: string[];
  skippedWritingStepIds: string[];
  /** The lesson from before the skip a skip notice names, for "Turn back on". */
  skipRestore: Pick<
    LessonPlayerState,
    "position" | "queue" | "skippedWritingStepIds" | "unavailableStepIds"
  > | null;
  /** Null on the screen the lesson opened with, which the device times from its first frame. */
  stepStartedAt: number | null;
  steps: Record<string, PlayableLibraryStep>;
  /** Null outside a language lesson, whose missed lines come back at its end. */
  targetLanguage: string | null;
  unavailableStepIds: string[];
  refusedSteps: string[];
  unsavedAnswers: boolean;
};

export type LessonPlayerAction =
  | {
      answer: LessonPlayerAnswer;
      result: LessonStepResult;
      stepId: string;
      position: number;
      type: "practiceRetried";
    }
  | { answer: LessonPlayerAnswer | null; stepId: string; type: "selectAnswer" }
  | {
      /** For an answer nobody typed or picked, such as a line said aloud. */
      answer?: LessonPlayerAnswer;
      counts: boolean;
      /** A try on a tool that didn't work: it stays there, and nothing is sent or scored. */
      isTry?: boolean;
      result: LessonStepResult;
      stepId: string;
      type: "checkResolved";
    }
  | {
      attemptId: string;
      refused?: boolean;
      savedMistake: boolean;
      stepId: string;
      type: "checkConfirmed";
    }
  | { dispute: SpokenDispute | null; stepId: string; takeId: string; type: "disputeChanged" }
  /** With `stepId`, to one of a company's lesson's screens picked from their list. */
  | ({ type: "navigate" } & ({ direction: "next" | "prev" } | { stepId: string }))
  | { opening?: boolean; stepId?: string; type: "skipWriting" }
  | { opening?: boolean; stepIds: string[]; type: "skipSpeaking" }
  | { stepId: string; type: "practiceDeferred" }
  | { stepIds: string[]; type: "skipSteps" }
  | { type: "runFailed" }
  | { refusal: LessonRunRefusal; type: "runRefused" }
  | { result: LessonPlayerCompletionState["result"]; type: "completionSaved" }
  | {
      answers: LessonRunAnswers;
      /** Answers given on this device that the server may not have yet. */
      held: LessonRunAnswers;
      hyperdrive: LessonRunHyperdrive;
      replay: boolean;
      runId: string;
      saved: boolean;
      startedAt: string;
      optionalStepIds?: string[];
      place?: LessonPlace;
      type: "runStarted";
    }
  | {
      answers: LessonRunAnswers;
      recovered?: LessonPlace[];
      type: "unsentPlaced";
      /** What an earlier visit sent to be graded and never was. */
      ungraded?: { answer: LessonPlayerAnswer; stepId: string };
    }
  | {
      answers: LessonRunAnswers;
      optionalStepIds?: string[];
      pictures?: LessonPicture[];
      runId?: string;
      place?: LessonPlace;
      type: "runResynced";
    }
  | { issue?: CheckIssue; failedTake?: FailedTake; stepId: string; type: "checkFailed" }
  /** The same screens written again, such as after the learner picked another script. */
  | { steps: PlayableLibraryStep[]; type: "stepsRewritten" }
  | { stepId: string; type: "checkStarted" }
  | { type: "allSaved" }
  | { type: "completionFailed" }
  | { type: "completionRetried" }
  | { type: "practiceStarted" }
  | {
      type: "retryEdited";
      stepId: string;
      answer: LessonPlayerAnswer | null;
      shown: number;
      edit?: { key: string; value: string };
      waits?: boolean;
    }
  | { type: "practiceEdited"; stepId: string; key: string; value: string; waits?: boolean }
  | { type: "continue" }
  /** `works`: what came out is what the screen is for, which only a missed try isn't. */
  | { stepId: string; type: "drawnPlayed"; works: boolean }
  | { type: "engaged" }
  | { type: "explainFirst" }
  | { stepId: string; shown?: number; type: "hintShown" }
  | { type: "knowThis" }
  | { type: "recordingStarted" }
  | { type: "runStarting" }
  | { type: "saveFailed" }
  | { type: "skipRestored" }
  | { type: "tryAgain" };

export function createInitialState(
  lesson: Pick<PlayableLibraryLesson, "id" | "steps" | "targetLanguage"> & {
    hasMap: boolean;
    openers?: readonly PlayableLibraryStep[];
  },
): LessonPlayerState {
  const openerIds = (lesson.openers ?? []).map((step) => step.id);
  const played = [...(lesson.openers ?? []), ...lesson.steps];
  const steps = Object.fromEntries(played.map((step) => [step.id, step]));
  const queue = played.map((step) => step.id);

  return {
    actedOn: [],
    answers: {},
    checkFailed: false,
    checkIssue: null,
    completion:
      queue.length === 0 ? { failures: 0, result: null, status: "ready", testedOut: false } : null,
    drawnDone: [],
    engaged: false,
    enteredByContinue: false,
    firstAttempts: {},
    firstVerdicts: {},
    hasMap: lesson.hasMap,
    helped: [],
    lessonId: lesson.id,
    missedTry: null,
    misses: [],
    missing: {},
    notice: null,
    openerIds,
    passed: [],
    phase: queue.length === 0 ? "completed" : "playing",
    position: 0,
    queue,
    quickCheck: null,
    refusedSteps: [],
    results: {},
    retried: [],
    revealed: {},
    reviewing: false,
    rounds: {},
    run: { status: "idle" },
    selfCorrected: [],
    skipRestore: null,
    skippedWritingStepIds: [],
    stepStartedAt: null,
    steps,
    targetLanguage: lesson.targetLanguage,
    unavailableStepIds: [],
    unsavedAnswers: false,
  };
}

export function getCurrentStep(state: LessonPlayerState): PlayableLibraryStep | null {
  const id = state.queue[state.position];
  return id ? (state.steps[id] ?? null) : null;
}
