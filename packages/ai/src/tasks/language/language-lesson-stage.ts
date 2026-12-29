import { getBaseLanguage, isSameLanguage, usesNonLatinScript } from "@zoonk/utils/languages";
import { getReadingScripts } from "@zoonk/utils/reading-script";

/**
 * What a lesson asks of its learner follows where it sits: the `first` five lessons of a beginner
 * course, the rest of its A1-A2 band (`basic`), B1-B2 (`independent`) and C1-C2 (`proficient`).
 */
export type LanguageLessonStage = "basic" | "first" | "independent" | "proficient";

export type LanguageLessonPlace = {
  /** 1 to 5 for the lessons that open a beginner course; null for every other lesson. */
  firstLesson?: number | null;
  learnerLanguage: string;
  /** A CEFR level ("A2") or band ("A1–A2"). */
  level: string;
  targetLanguage: string;
};

/** A course opens with five lessons that assume nothing. */
export const FIRST_LESSONS = 5;

const FIRST_BUILDING_LESSON = 2;
const FIRST_WRITING_LESSON = 3;

export type LanguageLessonStageRules = {
  /** The learner builds lines of the language from tiles, alone and in a chat. */
  builds: boolean;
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
  stage: LanguageLessonStage;
  /** The learner types a line of the language, never yet in a script they're only starting to read. */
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
  targetLanguage,
}: LanguageLessonPlace): LanguageLessonStageRules {
  const stage = readStage({ firstLesson, level });
  const lesson = firstLesson ?? FIRST_LESSONS;
  const picksWrongOptions = stage === "first" || stage === "basic";

  const romanize =
    usesNonLatinScript(targetLanguage) && getReadingScripts(targetLanguage).length === 0;

  const typesNewScript = romanize && !isSameLanguage({ learnerLanguage, targetLanguage });

  return {
    builds: lesson >= FIRST_BUILDING_LESSON,
    picksWrongOptions,
    romanize,
    romanizeLines: romanize && (picksWrongOptions || getBaseLanguage(targetLanguage) === "ja"),
    stage,
    writes: stage === "first" ? lesson >= FIRST_WRITING_LESSON && !typesNewScript : true,
  };
}
