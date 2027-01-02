import { type ReaderScriptView } from "@zoonk/core/language/reading-script/reading-script-contract";
import {
  type LessonStepAnswer,
  type LessonStepCheckResult,
  type LibraryLessonCompletion,
  type LibraryLessonRun,
} from "@zoonk/core/lesson-player/contract";
import { type LessonClockInput } from "@zoonk/core/lesson-player/lesson-clock-contract";
import {
  type LessonPlace,
  type LessonPlaceInput,
} from "@zoonk/core/lesson-player/lesson-place-contract";
import {
  type LessonPicture,
  type PlayableLibraryLesson,
} from "@zoonk/core/lesson-player/playable-lesson";
import { type LessonClockOutcome } from "@zoonk/core/lesson-player/update-lesson-clock";
import { type LessonPlaceOutcome } from "@zoonk/core/lesson-player/update-lesson-place";
import {
  type ActivityHint,
  type ActivityHintInput,
} from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { type SandboxLanguage } from "@zoonk/core/library/activities/programs/program-languages";
import {
  type CodeRunPhase,
  type CodeRunResult,
} from "@zoonk/core/library/activities/programs/sandbox-contract";
import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { type HelpLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type SaveLesson } from "@zoonk/learn/saved-lessons/use-lesson-saves";
import { type SpokenDispute, type SpokenTakeRequests } from "@zoonk/learn/speech/spoken-dispute";
import { type ReadingScript } from "@zoonk/utils/reading-script";

export type {
  PlayableLanguageStep,
  PlayableLibraryLesson,
  PlayableLibraryStep,
  PlayableStepImage,
  PlayableWordHints,
} from "@zoonk/core/lesson-player/playable-lesson";

export type { LessonTutorConfig } from "./tutor/lesson-tutor-context";

/** The lesson as the host reads it for the learner, with the script they read its language in. */
export type LessonPlayerLessonInput = PlayableLibraryLesson & Partial<ReaderScriptView>;

export type LessonPlayerAnswer = LessonStepAnswer | { kind: "hook"; optionId: string };

export type SpokenAnswerHeard = Pick<
  SpokenAnswerGrade,
  "transcript" | "transcriptRomanization" | "words" | "wordsToPractice"
>;

export type LessonStepResult = LessonStepCheckResult & {
  answerText: string | null;
  attemptId?: string;
  /** A wrong spoken take the learner can still say they said right, or did. */
  dispute?: SpokenDispute | null;
  /** The learner said a spoken take was right, so it counts neither way, as a run restores it. */
  disputed?: boolean;
  heard: SpokenAnswerHeard | null;
  /** Asked only so they decide first, as on a company's page: nothing counts, keeps or repeats it. */
  isGuess?: boolean;
  /** A verdict given on the device whose save the server hasn't answered yet. */
  savePending?: boolean;
};

type LessonPlayerTier = "free" | "guest" | "plus";

export type LessonRunRefusal =
  | { reason: "limitReached"; tier: LessonPlayerTier }
  | {
      availableAt: string;
      period: "rolling30Days";
      reason: "limitReached";
      /** `plus`: the company that pays for them has no room until then. */
      tier: "free" | "plus";
      /** How many lessons a free learner starts in 30 days, as the server counts them. */
      total: number | null;
    }
  | { reason: "notFound" }
  | { reason: "slowDown"; retryAfterSeconds: number }
  | { reason: "unauthorized" };

/** Answers must be ordered oldest first, including earlier unfinished sittings. */
export type LessonRunAnswers = LibraryLessonRun["answers"];

export type LessonRunHyperdrive = LibraryLessonRun["hyperdrive"];

export type LessonStartOutcome =
  | { reason: "failed" }
  | { reason: "opened" }
  | LessonRunRefusal
  | {
      answers: LessonRunAnswers;
      clockId: string | null;
      hyperdrive: LessonRunHyperdrive;
      /** Whether the run is a guest's, the only kind that takes up a visitor's work. */
      isGuest?: boolean;
      /** Whose run it is: answers not saved yet are kept on the device under this learner. */
      learnerId: string;
      optionalStepIds?: string[];
      place?: LessonPlace;
      reason: "started";
      /** The learner already finished this lesson, so its end offers no next lesson. */
      replay: boolean;
      runId: string;
      /** The learner kept this lesson to do again later. */
      saved: boolean;
      startedAt: string;
    };

/** Retry `failed` outcomes, an ended session included; `refused` outcomes must not be retried. */
export type LessonCheckOutcome =
  | { result: LessonStepCheckResult; status: "checked" }
  | { status: "failed" }
  | { status: "refused" };

/**
 * `incomplete`: the server is missing an answer the learner gave (it never arrived), so the
 * lesson goes back to that screen instead of asking to save again and again.
 */
export type LessonCompletionOutcome =
  | { completion: LibraryLessonCompletion; status: "completed" }
  | { status: "failed" }
  | { status: "incomplete" };

export type AnswerExplanationOutcome =
  | { explanation: string; status: "explained" }
  | { status: "failed" }
  | HelpLimit;

export type SpokenAnswerOutcome =
  | { grade: SpokenAnswerGrade; status: "graded" }
  | { status: "failed" }
  | HelpLimit
  | { status: "missedStart" }
  | { status: "noSpeech" };

/** Nobody may listen, or nobody could: the learner compares it by ear, and it counts neither way. */
export type Unheard = { status: "unheard" };

export type ActivityHintOutcome =
  | ({ status: "hinted" } & ActivityHint)
  | { status: "alreadyAsked" }
  | { status: "failed" }
  | HelpLimit;

/**
 * `offline`: the request or its stream broke off; `serverError`: the server failed before it
 * answered. Either way the same `requestId` may still have run, so it is sent again to retry, and
 * the server answers it once. `unavailable`: the server answered that it couldn't run it.
 * `tooLong`: the program is over `MAX_CODE_BYTES`, so it never runs as it is.
 */
export type CodeRunOutcome =
  | { result: CodeRunResult; status: "finished" }
  | { status: "alreadyRunning" }
  | { status: "offline" }
  | { status: "serverError" }
  | { status: "tooLong" }
  | { status: "unavailable" }
  | HelpLimit;

/** `input` is the lines the program reads on standard input, in order. */
export type RunCode = (input: {
  code: string;
  input: readonly string[];
  language: SandboxLanguage;
  onPhase: (phase: CodeRunPhase) => void;
  requestId: string;
}) => Promise<CodeRunOutcome>;

export type ExampleLine = { line: string | null };

export type LessonViewer = {
  /** Guests whose progress moved to this learner. */
  guestIds?: string[];
  guestRuns?: { guestId: string; runId: string }[];
  isGuest?: boolean;
  /** Null for a visitor, whose first action makes a guest. */
  learnerId: string | null;
  /** The guest a visitor became on this visit. */
  madeGuest?: { current: string | null };
};

/** Hosts own auth and transport; omitting an optional adapter disables its controls. */
export type LessonPlayerAdapters = {
  /** Retries must reuse the answer's `attemptId` so the server records it only once. */
  uploadSketch?: (input: { file: File; runId: string; stepId: string }) => Promise<string | null>;
  checkStep: (input: {
    practiceAction?: "prepare" | "defer" | "record";
    recording?: string;
    answer: LessonStepAnswer;
    /** When it was given, only for one given before the run started. */
    answeredAt?: string;
    attemptId: string;
    durationMs: number;
    retryRound?: number;
    runId: string;
    stepId: string;
    usedHelp: boolean;
  }) => Promise<LessonCheckOutcome>;
  /** `dismissPlacementOffer`: the learner's "Not now" on a finished lesson's offer to check their level. */
  completeLesson: (input: {
    dismissPlacementOffer?: boolean;
    runId: string;
    skippedWritingStepIds?: string[];
  }) => Promise<LessonCompletionOutcome>;
  /** Reads saved examples only; opening a screen must never generate one. Null means the read failed. */
  getExampleLine?: (input: { stepId: string }) => Promise<ExampleLine | null>;
  /** Writes all missing lesson examples in one call after a learner action. Null means failure or refusal. */
  requestExampleLine?: (input: { stepId: string }) => Promise<ExampleLine | null>;
  getLessonFigures?: () => Promise<Pick<
    PlayableLibraryLesson,
    "appliedFigures" | "pendingChangeId"
  > | null>;
  /** Omit `stepIds` to read every screen's pictures. */
  getLessonPictures?: (stepIds?: string[]) => Promise<LessonPicture[]>;
  explainAnswer?: (input: { answer: string; stepId: string }) => Promise<AnswerExplanationOutcome>;
  /** Without this adapter, spoken screens accept typed answers. */
  gradeSpokenAnswer?: (input: {
    attemptId: string;
    audio: Blob;
    durationMs: number;
    micStartupMs?: number;
    /** Only for a screen of an earlier lesson that opens this one. */
    runId?: string;
    stepId: string;
    /** Whether a line to say from memory was shown first; absent for any other line. */
    usedHelp?: boolean;
  }) => Promise<SpokenAnswerOutcome | Unheard>;
  hint?: (input: ActivityHintInput & { stepId: string }) => Promise<ActivityHintOutcome>;
  runCode?: RunCode;
  /** "I said it right" on a wrong spoken verdict, and sending that take; without them it isn't offered. */
  spokenTakes?: SpokenTakeRequests;
  /** Saves the lesson for later, or stops keeping it; without it, the player has no bookmark. */
  saveLesson?: SaveLesson;
  /** Keeps which way around the learner holds instruments; without it, it holds for this lesson only. */
  saveLeftHanded?: (leftHanded: boolean) => Promise<boolean>;
  /** Keeps the learner's Sounds preference; without it, the menu's switch holds for this lesson only. */
  saveSounds?: (enabled: boolean) => Promise<boolean>;
  /**
   * Saves the script the learner reads the lesson's language in and resolves once the host passes
   * the lesson again, written in it; false when it didn't save. Without it, the menu has no switch.
   */
  setReadingScript?: (script: ReadingScript) => Promise<boolean>;
  updateLessonPlace?: (input: LessonPlaceInput) => Promise<LessonPlaceOutcome | null>;
  /** `onGuest`: a visitor's start made a guest, told at once since the start itself can still fail. */
  startLesson: (
    input?: { runId: string },
    options?: { onGuest?: (guestId: string) => void },
  ) => Promise<LessonStartOutcome>;
  /**
   * Must outlive the page, since a pause goes out as it hides. Resolves `null` when the
   * transition didn't get through, so it's sent again under the same sequence.
   */
  updateLessonClock?: (input: LessonClockInput) => Promise<LessonClockOutcome | null>;
};

export type LessonPlayerRoutes = {
  /** Where a finished lesson's offer to check the learner's level opens; without it, none is offered. */
  checkLevel?: (offer: NonNullable<LibraryLessonCompletion["placementOffer"]>) => string;
  mistakes: string;
  exit: string;
  /** Set when `exit` points to the lesson's chapter or language unit. */
  exitTo: "chapter" | "unit" | null;
  nextLesson: string | null;
  /** The goal's questions, which lesson 1's end offers once when they were put off. */
  personalize?: (goalId: string) => string;
  /** The goal's setup, ending on its plan's reveal. */
  seePlan: (goalId: string) => string;
  signUp: string;
  /** Where a learner past a limit subscribes; left out where the host sells no subscription. */
  upgrade?: string;
};

export type LessonPlayerCompletionState = {
  /** Saves that failed in a row. */
  failures: number;
  result: LibraryLessonCompletion | null;
  status: "failed" | "saved" | "saving";
  /** True when I know this passed every check and skipped the rest. */
  testedOut: boolean;
};

export type LessonPlayerLesson = Pick<
  PlayableLibraryLesson,
  "id" | "language" | "steps" | "summary" | "title"
>;
