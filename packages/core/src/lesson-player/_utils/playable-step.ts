import { definitionNamesWord } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { type CourseLevel, type Step, type StepKind } from "@zoonk/db";
import { getActivityAnswerRules } from "../../library/activities/activity-answers";
import { getExploreExpected } from "../../library/activities/activity-expected";
import { withExampleLineSlot } from "../../library/example-lines/_utils/example-line-slot";
import { scorePlay } from "../../library/instruments/score-play";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import { type LessonLanguages } from "../../player/contracts/build-word-bank-options";
import { type ExerciseKind, isExerciseKind } from "../../player/contracts/exercise-content";
import {
  type ExerciseResources,
  type SerializedStep,
  readsItself,
  serializeExerciseSteps,
} from "../../player/contracts/prepare-lesson-data";
import {
  type PlayableActivityStep,
  type PlayableExplanationStep,
  type PlayableLanguageStep,
  type PlayableLibraryStep,
  type PlayableSpokenAnswerStep,
  type PlayableTeachingStep,
  type PlayableTeachingStepOf,
  type PlayableWordHints,
  type TeachingStepKind,
} from "../playable-lesson";
import { withLinesFromMemory } from "./lines-met";
import { reportUnplayableStep } from "./report-unplayable-step";
import { getScreenPictures } from "./screen-pictures";
import { type CitedRow, getStepCitation, markExplanationsNotInMaterial } from "./step-citation";

export type ScreenRow = Omit<Step, "marks" | "stagedItem"> &
  Parameters<typeof getScreenPictures>[0]["row"];

export type PlayableStepRow = ScreenRow & CitedRow;

export type LessonPairResources = ExerciseResources & {
  wordHints: ReadonlyMap<string, PlayableWordHints>;
};

const TEACHING_KINDS = new Set<StepKind>([
  "activity",
  "check",
  "explanation",
  "hook",
  "spokenAnswer",
  "summary",
  "typedAnswer",
  "workedExample",
]);

const WORD_EXERCISE_KINDS = new Set<StepKind>(["translation", "vocabulary"]);
const SENTENCE_EXERCISE_KINDS = new Set<StepKind>(["listening", "reading", "reply"]);

export function isTeachingKind(kind: StepKind): kind is TeachingStepKind {
  return TEACHING_KINDS.has(kind);
}

export function readTeachingScreen<TKind extends TeachingStepKind>(kind: TKind, row: ScreenRow) {
  const parsed = safeParseStepContent(kind, row.content);

  if (!parsed.success) {
    reportUnplayableStep({ defect: "invalidContent", error: parsed.error, row });
    return null;
  }

  const screen = getScreenPictures({ content: parsed.data, kind, row });

  if (!screen.content) {
    reportUnplayableStep({ defect: "pictureMissing", row });
    return null;
  }

  return { ...screen, content: screen.content };
}

function buildTeachingStep<TKind extends TeachingStepKind>(
  kind: TKind,
  row: PlayableStepRow,
): PlayableTeachingStepOf<TKind> | null {
  const screen = readTeachingScreen(kind, row);

  if (!screen) {
    return null;
  }

  const { optionPictures, ...pictures } = screen;

  return {
    ...pictures,
    citation: getStepCitation(row),
    id: row.id,
    ...(Object.keys(optionPictures).length > 0 ? { optionPictures } : {}),
    kind,
    marks: null,
    position: row.position,
    skillId: row.skillId,
  };
}

function buildActivityStep(row: PlayableStepRow): PlayableActivityStep | null {
  const step = buildTeachingStep("activity", row);

  if (step?.content.template !== "play") {
    return step && { ...step, ...getActivityAnswerRules(step.content) };
  }

  const score = scorePlay(step.content.fields);

  if (!score) {
    reportUnplayableStep({ defect: "invalidContent", row });
    return null;
  }

  return { ...step, ...getActivityAnswerRules(step.content), score };
}

/** What the explore draws beside its fields follows the explanation's content, a learner's own version included. */
function withExploreDetails(step: PlayableTeachingStepOf<"explanation">): PlayableExplanationStep {
  const { explore } = step.content;
  const exploreExpected = explore ? getExploreExpected(explore) : null;

  const score = explore?.template === "play" ? scorePlay(explore.fields) : null;

  return { ...step, exploreExpected: exploreExpected ?? undefined, ...(score && { score }) };
}

function buildExplanationStep(row: PlayableStepRow): PlayableExplanationStep | null {
  const step = buildTeachingStep("explanation", row);
  return step && withExploreDetails(withExampleLineSlot(step));
}

function buildSpokenAnswerStep({
  listening,
  row,
}: {
  listening: ReadonlyMap<string, SerializedStep>;
  row: PlayableStepRow;
}): PlayableSpokenAnswerStep | null {
  const step = buildTeachingStep("spokenAnswer", row);
  return step && { ...step, listening: listening.get(row.id) ?? null };
}

function toTeachingStep({
  kind,
  listening,
  row,
}: {
  kind: TeachingStepKind;
  listening: ReadonlyMap<string, SerializedStep>;
  row: PlayableStepRow;
}): PlayableTeachingStep | null {
  switch (kind) {
    case "activity":
      return buildActivityStep(row);
    case "check":
      return buildTeachingStep("check", row);
    case "explanation":
      return buildExplanationStep(row);
    case "hook":
      return buildTeachingStep("hook", row);
    case "spokenAnswer":
      return buildSpokenAnswerStep({ listening, row });
    case "summary":
      return buildTeachingStep("summary", row);
    case "typedAnswer":
      return buildTeachingStep("typedAnswer", row);
    case "workedExample":
      return buildTeachingStep("workedExample", row);
    default:
      return null;
  }
}

type ExerciseText = {
  kind: ExerciseKind;
  /** The lesson is in the learner's own language (see `isSameLanguage`). */
  sameLanguage: boolean;
  sentence: ExerciseResources["lessonSentences"][number] | null;
  word: ExerciseResources["lessonWords"][number] | null;
};

function showsOwnAnswer({ kind, sameLanguage, sentence, word }: ExerciseText): boolean {
  const namesItself = word
    ? definitionNamesWord({ definition: word.translation, word: word.word })
    : false;

  const showsItself = sentence ? readsItself(sentence) : false;

  switch (kind) {
    case "vocabulary":
      return sameLanguage && namesItself;
    case "translation":
      return namesItself;
    case "reading":
      return showsItself;
    case "listening":
      return showsItself && !sentence?.audioUrl;
    case "alphabet":
    case "fillBlank":
    case "matchColumns":
    case "reply":
    case "multipleChoice":
      return false;
    default:
      return false;
  }
}

export function isExerciseRow<TRow extends ScreenRow>(
  row: TRow,
): row is TRow & { kind: ExerciseKind } {
  return isExerciseKind(row.kind);
}

export function toExerciseInput({
  resources,
  row,
  sameLanguage,
}: {
  resources: ExerciseResources;
  row: ScreenRow & { kind: ExerciseKind };
  sameLanguage: boolean;
}) {
  const word = resources.lessonWords.find((item) => item.id === row.wordId) ?? null;
  const sentence = resources.lessonSentences.find((item) => item.id === row.sentenceId) ?? null;

  if (
    (WORD_EXERCISE_KINDS.has(row.kind) && !word) ||
    (SENTENCE_EXERCISE_KINDS.has(row.kind) && !sentence)
  ) {
    if (!row.retiredAt) {
      reportUnplayableStep({ defect: "wordOrSentenceMissing", row });
    }

    return [];
  }

  if (showsOwnAnswer({ kind: row.kind, sameLanguage, sentence, word })) {
    return [];
  }

  return [
    { content: row.content, id: row.id, kind: row.kind, position: row.position, sentence, word },
  ];
}

function toExerciseSteps({
  languages,
  resources,
  rows,
  sameLanguage,
}: {
  languages: LessonLanguages;
  resources: LessonPairResources;
  rows: PlayableStepRow[];
  sameLanguage: boolean;
}): Map<string, PlayableLanguageStep> {
  const exerciseRows = rows.filter((row) => isExerciseRow(row));
  const inputs = exerciseRows.flatMap((row) => toExerciseInput({ resources, row, sameLanguage }));
  const serialized = serializeExerciseSteps({ languages, resources, steps: inputs });
  const rowsById = new Map(exerciseRows.map((row) => [row.id, row]));

  return new Map(
    serialized.flatMap((exercise) => {
      const row = rowsById.get(exercise.id);

      if (!row) {
        return [];
      }

      const hints =
        WORD_EXERCISE_KINDS.has(row.kind) && row.wordId
          ? resources.wordHints.get(row.wordId)
          : null;

      const step: PlayableLanguageStep = {
        exercise,
        id: row.id,
        kind: row.kind,
        position: row.position,
        skillId: row.skillId,
        wordHints: hints ?? null,
      };

      return [[row.id, step]];
    }),
  );
}

/** Each spoken screen's sentence as another exercise on it: heard, or built from tiles. */
function toSpokenFallbacks({
  kind,
  languages,
  resources,
  rows,
  sameLanguage,
}: {
  kind: "listening" | "reading";
  languages: LessonLanguages;
  resources: LessonPairResources;
  rows: PlayableStepRow[];
  sameLanguage: boolean;
}): Map<string, SerializedStep> {
  const inputs = rows.flatMap((row) => {
    const sentence = resources.lessonSentences.find((item) => item.id === row.sentenceId);

    return row.kind === "spokenAnswer" &&
      sentence &&
      !showsOwnAnswer({ kind, sameLanguage, sentence, word: null })
      ? [{ content: {}, id: row.id, kind, position: row.position, sentence, word: null }]
      : [];
  });

  const serialized = serializeExerciseSteps({ languages, resources, steps: inputs });
  return new Map(serialized.map((exercise) => [exercise.id, exercise]));
}

/** Omits unservable screens; reads, checks, and completion must share this selection. */
export function toPlayableSteps({
  languages,
  level,
  metBefore = false,
  resources,
  rows,
  sameLanguage,
}: {
  languages: LessonLanguages;
  level: CourseLevel;
  metBefore?: boolean;
  resources: LessonPairResources;
  rows: PlayableStepRow[];
  sameLanguage: boolean;
}): PlayableLibraryStep[] {
  const exercises = toExerciseSteps({ languages, resources, rows, sameLanguage });
  const spoken = { languages, resources, rows, sameLanguage };
  const listening = toSpokenFallbacks({ ...spoken, kind: "listening" });

  const steps = rows.flatMap((row) => {
    const step = isTeachingKind(row.kind)
      ? toTeachingStep({ kind: row.kind, listening, row })
      : exercises.get(row.id);

    return step ? [step] : [];
  });

  return markExplanationsNotInMaterial({
    rows,
    steps: withLinesFromMemory({
      building: toSpokenFallbacks({ ...spoken, kind: "reading" }),
      level,
      metBefore,
      steps,
    }),
  });
}
