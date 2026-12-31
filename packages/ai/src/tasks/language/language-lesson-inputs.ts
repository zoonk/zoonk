import { formatLocalContext } from "../_utils/language-context";
import { getLanguagePromptContext } from "../_utils/prompt-language";
import { type ContentStage } from "../_utils/stage";
import { toBullets } from "../_utils/to-bullets";
import { readStageRules } from "./language-lesson-stage";
import { getLearnerName } from "./learner-names";

/** How an earlier lesson of the chapter worded what comes back: what it means and how it sounds. */
export type ShownWording = {
  /** Why people say a line, which its lesson showed under it; a word has none. */
  explanation?: string;
  /** A word's respelling for this reader; a line has none. */
  pronunciation?: string | null;
  romanization: string | null;
  text: string;
  translation: string;
};

/** What somebody said in a chat, under what the chat calls them: "Your new neighbor". */
export type SaidLine = { partner: string; text: string };

export type LanguageLessonInputs = {
  readerStage?: ContentStage | null;
  learnerLanguage: string;
  targetLanguage: string;
  /** A CEFR level ("A2") or band ("A1–A2"). */
  level: string;
  unitTitle: string;
  unitCanDos: string[];
  lessonTitle: string;
  lessonDescription: string;
  lessonCanDo?: string | null;
  /** How many chapters of its beginner course come before its own; null outside of one. */
  chaptersBefore?: number | null;
  /** 1 to 5 for the lessons that open a beginner course; null for every other lesson. */
  firstLesson?: number | null;
  /**
   * What the chapter's earlier lessons showed, the only earlier forms a beginner builds with: a
   * learner's own path may have skipped or moved any other chapter.
   */
  chapterLines?: string[];
  chapterWords?: string[];
  /** The wording of those lines and words, in the order the chapter taught them. */
  chapterWording?: ShownWording[];
  /** The new words of the lesson just before it in the chapter, which this one brings back. */
  lastWords?: string[];
  scene?: boolean;
  /** What the other people said in the chapter's earlier lessons. The learner never built these. */
  theirLines?: SaidLine[];
  /** Words the level's earlier chapters taught: another reading can still be new. */
  knownWords?: string[];
};

function formatList(name: string, values: readonly string[]): string {
  return `    ${name}:\n${toBullets(values)}`;
}

/** "Bis bald" = "Até logo", read "BIS BALT". */
function withWording(texts: readonly string[], wording: readonly ShownWording[]): string[] {
  return texts.map((text) => {
    const shown = wording.find((item) => item.text === text);

    return shown
      ? `“${text}” = “${shown.translation}”${shown.pronunciation ? `, read “${shown.pronunciation}”` : ""}`
      : text;
  });
}

function formatTaughtBefore(params: LanguageLessonInputs): string {
  const { picksWrongOptions, stage } = readStageRules(params);

  const {
    chapterLines = [],
    chapterWording = [],
    chapterWords = [],
    firstLesson,
    knownWords = [],
    lastWords = [],
    scene,
    theirLines = [],
  } = params;

  // A scene has no cards, and a respelling it's shown ends up where a romanization goes.
  const wording = scene
    ? chapterWording.map((item) => ({ ...item, pronunciation: null }))
    : chapterWording;

  const older = scene ? chapterWords : chapterWords.filter((word) => !lastWords.includes(word));

  return [
    ...(firstLesson ? [`    LESSON_NUMBER: ${firstLesson}`] : []),
    ...(scene ? [] : [formatList("LAST_LESSON_WORDS", withWording(lastWords, wording))]),
    formatList("CHAPTER_WORDS", withWording(older, wording)),
    ...(picksWrongOptions || scene
      ? [formatList("CHAPTER_LINES", withWording(chapterLines, wording))]
      : []),
    formatList(
      "THEIR_LINES",
      theirLines.map(({ partner, text }) => `${partner}: “${text}”`),
    ),
    ...(stage === "first" ? [] : [formatList("KNOWN_WORDS", knownWords)]),
  ].join("\n");
}

export function formatLanguageLessonInputs(params: LanguageLessonInputs): string {
  const learnerName = getLearnerName(params.targetLanguage);

  const languages = getLanguagePromptContext({
    targetLanguage: params.targetLanguage,
    userLanguage: params.learnerLanguage,
  });

  return `
    TARGET_LANGUAGE: ${languages.targetLanguageName}
    LEARNER_LANGUAGE: ${languages.userLanguageName}
${formatLocalContext({ country: null, language: params.targetLanguage, register: false, shared: false })}
    LEVEL: ${params.level}
    UNIT: ${params.unitTitle}
    UNIT_CAN_DOS:
${toBullets(params.unitCanDos)}
    LESSON_TITLE: ${params.lessonTitle}
    LESSON_DESCRIPTION: ${params.lessonDescription}
    LESSON_CAN_DO: ${params.lessonCanDo ?? "none"}
${learnerName ? `    LEARNER_NAME: ${learnerName}\n` : ""}${formatTaughtBefore(params)}
  `;
}
