import { getBaseLanguage, isSameLanguage, usesNonLatinScript } from "@zoonk/utils/languages";
import { getReadingScripts } from "@zoonk/utils/reading-script";
import { countBasicSignLessons } from "@zoonk/utils/script-signs";

/**
 * What a lesson asks of its learner follows where it sits: the `first` five lessons of a beginner
 * course, the rest of its A1-A2 band (`basic`), B1-B2 (`independent`) and C1-C2 (`proficient`).
 */
type LanguageLessonStage = "basic" | "first" | "independent" | "proficient";

export type LanguageLessonPlace = {
  /** How many chapters of its beginner course come before its own; null outside of one. */
  chaptersBefore?: number | null;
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

/**
 * How many chapters open a beginner course. Any of them can be a newcomer's first after the
 * greetings, since learners move chapters.
 */
const EARLY_CHAPTERS = 4;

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
 * How much a beginner says in one go, in syllables, since a tile can hold one or seven. In lessons
 * walked end to end, the lines that stayed easy took at most 11. The hard ones took more, or had a
 * word past 5. A phrase learned in the first lessons past 7 was the hardest thing in them, and so
 * was one past 6 that only the other person says.
 */
const MAX_SYLLABLES = { earlyLine: 11, firstPhrase: 7, line: 14, phrase: 9, untaught: 6, word: 5 };

/** Japanese counts in beats, shorter than syllables: "konnichiwa" is five. */
const BEATS_PER_SYLLABLE = 1.5;

/** What a listening screen has a beginner build in their own language. */
const MAX_MEANING_TILES = 7;

/**
 * A newcomer reads and hears every word the other person says, so a course's first chapters keep
 * each turn as short as a line of their own, whatever it takes to end the chat.
 */
const MAX_THEIR_WORDS = 6;

/**
 * One sitting, before the map that closes a lesson. From B1 up a screen holds more to read and
 * write, so fewer fit.
 */
const MAX_SCREENS: Record<LanguageLessonStage, number> = {
  basic: 17,
  first: 17,
  independent: 15,
  proficient: 15,
};

/**
 * The most a learner says in one line, one phrase taught and one word, in `unit`. Where the other
 * person's turns are short too, a turn takes no more than a line, and a phrase nobody taught no more
 * than `untaught`.
 */
export type SpokenLimits = {
  line: number;
  phrase: number;
  unit: "beats" | "syllables";
  untaught: number;
  word: number;
};

export type LanguageLessonStageRules = {
  /** The most tiles a line only heard has in the learner's language; null above beginner. */
  maxMeaningTiles: number | null;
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
  /**
   * The learner holds a simple conversation, from the course's A1 chapters or from before it, so a
   * line takes the language's basics for granted and no card goes to one.
   */
  knowsBasics: boolean;
  /**
   * Lines are written in kana, with no kanji, while the course's reading lessons still teach kana.
   * Chinese and Korean have one way to be written, so theirs always take it.
   */
  kana: boolean;
  /** Null above beginner. */
  maxSpoken: SpokenLimits | null;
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
   * The learner types a line of the language. In a script that's new to them, only from B1 up: a
   * beginner is still learning to read it.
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

function readSpokenLimits({
  early,
  first,
  targetLanguage,
}: {
  early: boolean;
  first: boolean;
  targetLanguage: string;
}): SpokenLimits {
  const inBeats = getBaseLanguage(targetLanguage) === "ja";

  const toUnit = (syllables: number) =>
    inBeats ? Math.floor(syllables * BEATS_PER_SYLLABLE) : syllables;

  return {
    line: toUnit(early ? MAX_SYLLABLES.earlyLine : MAX_SYLLABLES.line),
    phrase: toUnit(first ? MAX_SYLLABLES.firstPhrase : MAX_SYLLABLES.phrase),
    unit: inBeats ? "beats" : "syllables",
    untaught: toUnit(MAX_SYLLABLES.untaught),
    word: toUnit(MAX_SYLLABLES.word),
  };
}

function writesInKana({
  chaptersBefore,
  learnerLanguage,
  stage,
  targetLanguage,
}: Pick<LanguageLessonPlace, "chaptersBefore" | "learnerLanguage" | "targetLanguage"> & {
  stage: LanguageLessonStage;
}): boolean {
  if (getBaseLanguage(targetLanguage) !== "ja") {
    return false;
  }

  const kanaChapters = countBasicSignLessons({ readerLanguage: learnerLanguage, targetLanguage });
  return stage === "first" || (stage === "basic" && (chaptersBefore ?? Infinity) < kanaChapters);
}

function isEarly({
  chaptersBefore,
  knowsBasics,
  stage,
}: Pick<LanguageLessonPlace, "chaptersBefore"> & {
  knowsBasics: boolean;
  stage: LanguageLessonStage;
}): boolean {
  const opens = (chaptersBefore ?? Infinity) < EARLY_CHAPTERS;
  return stage === "first" || (stage === "basic" && !knowsBasics && opens);
}

export function readStageRules({
  chaptersBefore,
  firstLesson,
  learnerLanguage,
  level,
  scene = false,
  targetLanguage,
}: LanguageLessonPlace): LanguageLessonStageRules {
  const stage = readStage({ firstLesson, level });
  const lesson = firstLesson ?? FIRST_LESSONS;
  const picksWrongOptions = stage === "first" || stage === "basic";
  const first = stage === "first";
  const knowsBasics = stage === "basic" && level === "A2";
  const early = isEarly({ chaptersBefore, knowsBasics, stage });
  const { said, tiles } = firstLesson === 1 ? OPENING_LINE : LINE_LENGTHS[stage];

  const romanize =
    usesNonLatinScript(targetLanguage) && getReadingScripts(targetLanguage).length === 0;

  const typesNewScript = romanize && !isSameLanguage({ learnerLanguage, targetLanguage });

  return {
    kana: writesInKana({ chaptersBefore, learnerLanguage, stage, targetLanguage }),
    knowsBasics,
    maxMeaningTiles: picksWrongOptions ? MAX_MEANING_TILES : null,
    maxSaidWords: said,
    maxScreens: MAX_SCREENS[stage],
    maxSpoken: picksWrongOptions ? readSpokenLimits({ early, first, targetLanguage }) : null,
    maxTheirWords: early ? MAX_THEIR_WORDS : null,
    maxTiles: tiles,
    picksWrongOptions,
    romanize,
    romanizeLines: romanize && (picksWrongOptions || getBaseLanguage(targetLanguage) === "ja"),
    scene,
    stage,
    usesTiles: scene || stage !== "proficient",
    writes: !(picksWrongOptions && typesNewScript) && (!first || lesson >= FIRST_WRITING_LESSON),
  };
}
