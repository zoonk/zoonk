import { type CourseLevel } from "@zoonk/db";
import { type AppliedFigure } from "../lesson-questions/teaching-change-contract";
import { type ActivityRoundedAnswer } from "../library/activities/activity-answers";
import { type ActivityExpected } from "../library/activities/activity-expected-answer";
import { type LessonDrawing } from "../library/drawings/lesson-drawing";
import { type PlayScore } from "../library/instruments/play-score-contract";
import { type LessonMap } from "../library/lessons/lesson-map";
import { type StepMarks } from "../library/marks/step-marks-contract";
import { type MaterialCitation } from "../library/sources/material-question-contract";
import { type SourceCitation } from "../library/sources/source-citation";
import { type StepContentByKind } from "../library/steps/contract/step-contract";
import { type SerializedStep, type WordBankOption } from "../player/contracts/prepare-lesson-data";

export type TeachingStepKind =
  | "activity"
  | "check"
  | "explanation"
  | "hook"
  | "spokenAnswer"
  | "summary"
  | "typedAnswer"
  | "workedExample";

type LanguageExerciseKind = SerializedStep["kind"];

/** id identifies the media asset, not the step, so picture votes reach the image. */
export type PlayableStepImage = {
  alt: string;
  /** The picture moving, without sound. `url` is always the still. */
  clip?: { durationMs: number; url: string };
  height: number | null;
  id: string;
  url: string;
  width: number | null;
};

/** optionId identifies an option picture; omitted means the screen's main picture. */
export type LessonPicture = { image: PlayableStepImage; optionId?: string; stepId: string };

/** One thing to count on a screen's picture: the box it has to itself, as shares of the picture, and its number. */
export type CountedPlace = {
  audioUrl: string | null;
  height: number;
  left: number;
  /** The number as it's said, such as "two". */
  text: string;
  top: number;
  width: number;
};

/** The clips of a screen a child hears instead of reading. Null for a line somebody changed that has no clip yet. */
export type PlayableVoice = {
  /** What the voice says as the screen opens. */
  audioUrl: string | null;
  /** On a picture of things to count, each one in the order it's counted, for a child to touch. */
  count?: readonly CountedPlace[];
  /** By option id: its name when it's touched, and its reason after the check. */
  options?: Readonly<Record<string, { audioUrl: string | null; reasonAudioUrl: string | null }>>;
};

type PlayableStepBase = { id: string; position: number; skillId: string | null };

export type LessonStepCitation =
  | (MaterialCitation & { kind: "material" })
  | (SourceCitation & { kind: "source" })
  | { kind: "notInMaterial" };

export type PlayableTeachingStepOf<TKind extends TeachingStepKind> = PlayableStepBase & {
  citation: LessonStepCitation | null;
  content: StepContentByKind[TKind];
  image: PlayableStepImage | null;
  /** Wait for getLessonPictures while a requested screen picture is still being drawn. */
  imagePending: boolean;
  /** Original screen-generation time in epoch milliseconds; reopening does not restart its wait. */
  pictureWaitStartedAt?: number;
  kind: TKind;
  marks: StepMarks | null;
  /** Missing option pictures must fall back to their descriptions. */
  optionPictures?: Readonly<Record<string, PlayableStepImage>>;
  /** Only on a screen whose content is `heard`. */
  voice?: PlayableVoice;
};

/** Null listening means this screen has no sentence-backed fallback. */
export type PlayableSpokenAnswerStep = PlayableTeachingStepOf<"spokenAnswer"> & {
  /**
   * Set when the learner has already met the whole line, so the screen shows what it means and
   * hides the line itself. `tiles` is the bank to build it from for someone who can't talk now.
   */
  fromMemory?: { tiles: WordBankOption[] };
  listening: SerializedStep | null;
};

/** `roundedAnswer` is a `numeric` answer as every app writes it. Installed apps read `minTolerance`, which nothing sets. */
export type PlayableActivityStep = PlayableTeachingStepOf<"activity"> & {
  minTolerance: null;
  offersSolution: boolean;
  roundedAnswer: ActivityRoundedAnswer | null;
  score?: PlayScore;
};

/** `exploreExpected` is set only when its explore's template checks just the end state: that solved end state, drawn as main draws it. */
export type PlayableExplanationStep = PlayableTeachingStepOf<"explanation"> & {
  exploreExpected?: ActivityExpected;
  score?: PlayScore;
};

type OtherTeachingStepKind = Exclude<TeachingStepKind, "activity" | "explanation" | "spokenAnswer">;

export type PlayableTeachingStep =
  | PlayableActivityStep
  | PlayableExplanationStep
  | PlayableSpokenAnswerStep
  | { [TKind in OtherTeachingStepKind]: PlayableTeachingStepOf<TKind> }[OtherTeachingStepKind];

export type PlayableWordHints = { note: string | null; pronunciationTip: string | null };

export type PlayableLanguageStep = PlayableStepBase & {
  exercise: SerializedStep;
  kind: LanguageExerciseKind;
  /** Only on vocabulary and translation screens whose word has a note or a tip. */
  wordHints: PlayableWordHints | null;
};

export type PlayableLibraryStep = PlayableLanguageStep | PlayableTeachingStep;

/**
 * A listening sentence that is its own answer, as in a lesson in the learner's own language: read
 * instead of heard, it gives the answer away, so a learner who can't listen leaves it out.
 */
export function isDictation(step: PlayableLibraryStep): boolean {
  return (
    step.kind === "listening" && "exercise" in step && step.exercise.sentence?.readsItself === true
  );
}

export type PlayableLibraryLesson = {
  deferredPractice?: { runId: string; stepId: string };
  appliedFigures?: AppliedFigure[];
  pendingChangeId?: string;
  canDo: string | null;
  chapter: { id: string; title: string } | null;
  description: string;
  /** What the screens with `drawn` are drawn from. */
  drawing?: LessonDrawing;
  /** What its screens name by name, when it has no drawing to keep them. */
  icons?: LessonDrawing["icons"];
  id: string;
  language: string;
  level: CourseLevel;
  skills: { id: string; name: string }[];
  steps: PlayableLibraryStep[];
  /**
   * The map shown after the lesson's last screen. Null for a lesson that ends on its own summary.
   */
  summary: LessonMap | null;
  targetLanguage: string | null;
  title: string;
};
