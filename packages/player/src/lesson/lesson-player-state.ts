import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type LessonPicture } from "@zoonk/core/lesson-player/playable-lesson";
import { type SituationRunContext } from "@zoonk/core/library/simulations/situation-run";
import { type PlayerLessonOrder } from "@zoonk/core/profile/lens/lens-contract";
import { type HelpLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type SpokenDispute } from "@zoonk/learn/speech/spoken-dispute";
import { arrangeQueue, hasLinkedExplanations } from "./_utils/lesson-steps";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonPlayerCompletionState,
  type LessonPlayerLesson,
  type LessonRunAnswers,
  type LessonRunHyperdrive,
  type LessonRunRefusal,
  type LessonStepResult,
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
  | { status: "idle" }
  | { status: "starting" };

type QuickCheck = { missed: boolean; returnPosition: number; returnQueue: string[] };

/** What a situation starts from in the learner's world, by situation id. */
export type SituationContexts = Readonly<
  Record<string, Pick<SituationRunContext, "pending" | "starts">>
>;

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

type LessonOrderValue = PlayerLessonOrder["value"];

type LessonOrderState = {
  current: LessonOrderValue;
  /** Set once the learner switched before any screen was answered, to the order they picked. */
  early: LessonOrderValue | null;
  /** The quick check took over the lesson, so its order says nothing about the learner's. */
  forced: boolean;
  goal: LessonOrderValue;
  /** Switched after a screen was answered, so no early switch was kept. */
  late: boolean;
  linked: boolean;
  noticeOwed: boolean;
};

export type LessonPlayerState = {
  /**
   * The screens the learner worked on in this page, never set by restoring: a late run start leaves
   * them, and where the learner is, as they were.
   */
  actedOn: string[];
  answers: Record<string, LessonPlayerAnswer>;
  /** How many screens Back went inside the case in view, read-only, from its furthest (`revealed`). */
  challengeBack: number;
  checkFailed: boolean;
  failedTake?: FailedTake;
  checkIssue: CheckIssue | null;
  completion:
    | LessonPlayerCompletionState
    | { failures: number; result: null; status: "ready"; testedOut: boolean }
    | null;
  /** The learner pressed or typed in the player on this page, so a late run start leaves them where they are. */
  engaged: boolean;
  enteredByContinue: boolean;
  /** A question's attempt from before its retry started over, which its earlier copy still shows. */
  firstAttempts: Record<string, LessonAttempt>;
  firstVerdicts: Record<string, boolean>;
  hasMap: boolean;
  helped: string[];
  lessonId: string;
  localPlace?: LessonPlace;
  resumedPlace?: LessonPlace;
  /**
   * The first miss on a question the learner fixes themselves, while its verdict shows: its tiles
   * are marked and the answer stays hidden until "Try again".
   */
  missedTry: LessonStepResult | null;
  misses: { skillId: string | null; stepId: string }[];
  /** The screens a finished lesson came back to because the run still needs them. */
  missing: Record<string, MissingReason>;
  notice: MissingReason | SkipNotice | null;
  order: LessonOrderState;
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
  /** Read once when the lesson opens, so every replay of a run, the screen's and the buttons', agrees. */
  situationContexts: SituationContexts;
  skippedWritingStepIds: string[];
  /** The lesson from before the skip a skip notice names, for "Turn back on". */
  skipRestore: Pick<
    LessonPlayerState,
    "position" | "queue" | "skippedWritingStepIds" | "unavailableStepIds"
  > | null;
  startedAt: number;
  stepStartedAt: number;
  steps: Record<string, PlayableLibraryStep>;
  unavailableStepIds: string[];
  refusedSteps: string[];
  unsavedAnswers: boolean;
};

export type LessonPlayerAction =
  | { answer: LessonPlayerAnswer | null; stepId: string; type: "selectAnswer" }
  | { counts: boolean; result: LessonStepResult; stepId: string; type: "checkResolved" }
  | {
      attemptId: string;
      refused?: boolean;
      savedMistake: boolean;
      stepId: string;
      type: "checkConfirmed";
    }
  | { dispute: SpokenDispute | null; stepId: string; takeId: string; type: "disputeChanged" }
  | { direction: "next" | "prev"; type: "navigate" }
  | { opening?: boolean; stepId?: string; type: "skipWriting" }
  | { opening?: boolean; stepIds: string[]; type: "skipSpeaking" }
  | { stepIds: string[]; type: "skipSteps" }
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
  | { answers: LessonRunAnswers; recovered?: LessonPlace[]; type: "unsentPlaced" }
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
  | { type: "continue" }
  | { type: "engaged" }
  | { type: "switchOrder" }
  | { stepId: string; type: "hintShown" }
  | { type: "knowThis" }
  | { type: "recordingStarted" }
  | { type: "runStarting" }
  | { type: "saveFailed" }
  | { type: "skipRestored" }
  | { type: "tryAgain" };

export function createInitialState(
  lesson: Pick<LessonPlayerLesson, "id" | "steps"> & {
    hasMap: boolean;
    situationContexts?: SituationContexts;
  },
  order?: Pick<PlayerLessonOrder, "noticeOwed" | "value">,
): LessonPlayerState {
  const now = Date.now();
  const steps = Object.fromEntries(lesson.steps.map((step) => [step.id, step]));
  const ids = lesson.steps.map((step) => step.id);
  const linked = hasLinkedExplanations({ ids, steps });
  const value = order?.value ?? "tryFirst";
  const queue = arrangeQueue({ ids, order: value, steps });

  return {
    actedOn: [],
    answers: {},
    challengeBack: 0,
    checkFailed: false,
    checkIssue: null,
    completion:
      queue.length === 0 ? { failures: 0, result: null, status: "ready", testedOut: false } : null,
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
    order: {
      current: value,
      early: null,
      forced: false,
      goal: value,
      late: false,
      linked,
      noticeOwed: linked && Boolean(order?.noticeOwed),
    },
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
    situationContexts: lesson.situationContexts ?? {},
    skipRestore: null,
    skippedWritingStepIds: [],
    startedAt: now,
    stepStartedAt: now,
    steps,
    unavailableStepIds: [],
    unsavedAnswers: false,
  };
}

export function getCurrentStep(state: LessonPlayerState): PlayableLibraryStep | null {
  const id = state.queue[state.position];
  return id ? (state.steps[id] ?? null) : null;
}
