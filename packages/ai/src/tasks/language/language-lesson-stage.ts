import { getBaseLanguage, isSameLanguage, usesNonLatinScript } from "@zoonk/utils/languages";
import { getReadingScripts } from "@zoonk/utils/reading-script";

/**
 * What a lesson asks of its learner follows where it sits: the `first` five lessons of a beginner
 * course, the rest of its A1-A2 band (`basic`), B1-B2 (`independent`) and C1-C2 (`proficient`).
 */
type LanguageLessonStage = "basic" | "first" | "independent" | "proficient";

export type LanguageLessonPlace = {
  /** 1 to 5 for the lessons that open a beginner course; null for every other lesson. */
  firstLesson?: number | null;
  learnerLanguage: string;
  /** A CEFR level ("A2") or band ("A1–A2"). */
  level: string;
  scene?: boolean;
  targetLanguage: string;
};

/** A course opens with its first chapter's five lessons, which assume nothing. */
export const FIRST_LESSONS = 5;

const FIRST_WRITING_LESSON = 3;

/** How much of a line a learner holds in their head, by stage: tiles to arrange, words to say. */
const LINE_LENGTHS: Record<LanguageLessonStage, { said: number; tiles: number }> = {
  basic: { said: 6, tiles: 6 },
  first: { said: 4, tiles: 4 },
  independent: { said: 8, tiles: 6 },
  proficient: { said: 8, tiles: 6 },
};

/**
 * The course's first line is hello and a name, whole, whatever the polite hello takes ("Добар дан,
 * ја сам Ана"), and the learner says it with the line in view.
 */
const OPENING_LINE = { said: 5, tiles: 5 };

/**
 * A newcomer reads every word the other person says, so a course's first lessons keep each turn to
 * a line they can take in, whatever it takes to end the chat.
 */
const MAX_THEIR_WORDS = 6;

const MAX_SCREENS = 17;

export type LanguageLessonStageRules = {
  maxSaidWords: number;
  /** How long a lesson may grow when code repeats a line, so every new word is made three times. */
  maxScreens: number;
  /**
   * The most words the other person says in one turn; null where a longer line is part of the
   * lesson.
   */
  maxTheirWords: number | null;
  /** The most tiles a line built has, counted without the wrong ones. */
  maxTiles: number;
  /** Code picks every wrong option and extra tile, from what the lesson and its chapter show. */
  picksWrongOptions: boolean;
  /**
   * The writer romanizes words: a script code can't romanize itself, as it does Serbian's Cyrillic.
   */
  romanize: boolean;
  /**
   * Every line gets its romanization too, until the learner reads the script on their own. Japanese
   * always does, since nothing in a kanji says how it's read.
   */
  romanizeLines: boolean;
  scene: boolean;
  stage: LanguageLessonStage;
  /** Lines are built from tiles, alone and in a chat. From C1 up, only a scene's still are. */
  usesTiles: boolean;
  /**
   * The learner types a line of the language, never yet in a script they're only starting to read.
   */
  writes: boolean;
};

function readStage({
  firstLesson,
  level,
}: Pick<LanguageLessonPlace, "firstLesson" | "level">): LanguageLessonStage {
  if (firstLesson) {
    return "first";
  }

  if (level.startsWith("C")) {
    return "proficient";
  }

  return level.startsWith("B") ? "independent" : "basic";
}

export function readStageRules({
  firstLesson,
  learnerLanguage,
  level,
  scene = false,
  targetLanguage,
}: LanguageLessonPlace): LanguageLessonStageRules {
  const stage = readStage({ firstLesson, level });
  const lesson = firstLesson ?? FIRST_LESSONS;
  const picksWrongOptions = stage === "first" || stage === "basic";
  const { said, tiles } = firstLesson === 1 ? OPENING_LINE : LINE_LENGTHS[stage];

  const romanize =
    usesNonLatinScript(targetLanguage) && getReadingScripts(targetLanguage).length === 0;

  const typesNewScript = romanize && !isSameLanguage({ learnerLanguage, targetLanguage });

  return {
    maxSaidWords: said,
    maxScreens: MAX_SCREENS,
    maxTheirWords: stage === "first" ? MAX_THEIR_WORDS : null,
    maxTiles: tiles,
    picksWrongOptions,
    romanize,
    romanizeLines: romanize && (picksWrongOptions || getBaseLanguage(targetLanguage) === "ja"),
    scene,
    stage,
    usesTiles: scene || stage !== "proficient",
    writes: stage === "first" ? lesson >= FIRST_WRITING_LESSON && !typesNewScript : true,
  };
}
