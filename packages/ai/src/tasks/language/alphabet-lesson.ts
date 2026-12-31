import "server-only";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { listBasicSigns } from "@zoonk/utils/script-sign-sets";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { type ContentStage, fillStageRules } from "../_utils/stage";
import { toBullets } from "../_utils/to-bullets";
import { type LessonProblem, formatLessonProblems } from "../lesson-writer/format-lesson-plan";
import fixPrompt from "./alphabet-lesson-fix.prompt.md";
import promptTemplate from "./alphabet-lesson.prompt.md";

/**
 * Writes a script's reading lessons, under the name its calls and eval results are stored by. Few
 * are ever written and every learner of the script reads them, so quality wins: readers from two
 * makers preferred Terra's sounds and intros over Luna's (`alphabet-lesson/reading-lessons-terra`).
 * No other family passed the Portuguese floor, so Flash is only an outage route.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["openai/gpt-6-luna", "google/gemini-3.8-flash"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the script and what the lesson covers come before its screens, and a letter's sound and audio before the cue that describes them. */
const letterSchema = z.object({
  symbol: z.string(),
  readingAid: z.string(),
  ipa: z.string(),
  audioText: z.string(),
  pronunciation: z.string(),
  forms: z.array(z.object({ label: z.string(), symbol: z.string() })),
});

const schema = z.object({
  script: z.string(),
  title: z.string(),
  description: z.string(),
  canDo: z.string(),
  intro: z.array(z.object({ title: z.string(), text: z.string() })),
  letters: z.array(letterSchema).min(1),
  summary: z.array(z.string()).min(1),
});
/* oxlint-enable eslint/sort-keys */

export type AlphabetLessonContent = z.infer<typeof schema>;

type WrittenLetter = AlphabetLessonContent["letters"][number];

/** What learners see: a letter's IPA and the script's name guide the writer and aren't kept. */
export type PublishedAlphabetLesson = Omit<AlphabetLessonContent, "letters" | "script"> & {
  letters: Omit<WrittenLetter, "ipa">[];
};

export type ReadingWord = { romanization: string | null; translation: string; word: string };

type AlphabetTaskParams = {
  readerStage?: ContentStage | null;
  targetLanguage: string;
  learnerLanguage: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

export type AlphabetLessonInputs = Pick<AlphabetTaskParams, "readerStage"> & {
  /** The script's whole basic set is taught once this lesson is done. */
  completes: boolean;
  lesson: number;
  reads: string[];
  /** What the lesson teaches, chosen by code, as each card shows it. */
  signs: string[];
  words: readonly ReadingWord[];
};

export type GenerateAlphabetLessonParams = AlphabetTaskParams & AlphabetLessonInputs;

function formatWord({ romanization, translation, word }: ReadingWord): string {
  return `${word}${romanization ? ` (${romanization})` : ""}: ${translation}`;
}

/** The words the chapter taught by sound, for whoever writes, reviews or fixes its reading lesson. */
export function formatReadingWords(words: readonly ReadingWord[]): string {
  return `WORDS:\n${toBullets(words.map((word) => formatWord(word)))}`;
}

function formatInputs({ lesson, reads, signs, words }: AlphabetLessonInputs): string {
  return `
    LESSON_NUMBER: ${lesson}
    SIGNS: ${signs.join(" | ")}
    ${formatReadingWords(words)}
    READS: ${reads.join(" | ") || "none"}
  `;
}

function selectRules({
  readerStage,
  completes = false,
  learnerLanguage,
  lesson,
  targetLanguage,
  template,
}: Pick<AlphabetTaskParams, "learnerLanguage" | "targetLanguage"> &
  Partial<AlphabetLessonInputs> & { template: string }): string {
  const wholeWords = listBasicSigns(targetLanguage) === null;

  return selectPromptVariants({
    template: fillStageRules({ stage: readerStage, template }),
    variants: {
      completes,
      first: lesson === 1,
      school: Boolean(readerStage),
      sharedCharacters: wholeWords && getBaseLanguage(learnerLanguage) === "ja",
      wholeWords,
    },
  });
}

function formatLanguages(params: { learnerLanguage: string; targetLanguage: string }): string {
  const languages = getLanguagePromptContext({
    targetLanguage: params.targetLanguage,
    userLanguage: params.learnerLanguage,
  });

  return `
    TARGET_LANGUAGE: ${languages.targetLanguageName}
    LEARNER_LANGUAGE: ${languages.userLanguageName}
  `;
}

async function runAlphabetLessonTask({
  params,
  template,
  task,
  userPrompt,
}: {
  params: AlphabetTaskParams;
  task: string;
  template: string;
  userPrompt: string;
}) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;
  const systemPrompt = fillPromptLanguages({ ...params, letters: "teach", template });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task,
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

export async function generateAlphabetLesson(params: GenerateAlphabetLessonParams) {
  return runAlphabetLessonTask({
    params,
    task: "alphabet-lesson",
    template: selectRules({ ...params, template: promptTemplate }),
    userPrompt: `${formatLanguages(params)}${formatInputs(params)}`,
  });
}

/** The intro screens, then one card per letter: the screens a reviewer numbers its problems by. */
export function listAlphabetScreens(lesson: Pick<PublishedAlphabetLesson, "intro" | "letters">) {
  return [
    ...lesson.intro.map((content) => ({ content, kind: "explanation" as const })),
    ...lesson.letters.map((content) => ({ content, kind: "alphabet" as const })),
  ];
}

function formatPublishedLesson(lesson: PublishedAlphabetLesson): string {
  const screens = listAlphabetScreens(lesson).map((screen, index) => ({
    screen: index + 1,
    ...screen,
  }));

  return JSON.stringify(
    {
      canDo: lesson.canDo,
      description: lesson.description,
      screens,
      summary: lesson.summary,
      title: lesson.title,
    },
    null,
    1,
  );
}

function toPublishedLetter({
  audioText,
  forms,
  pronunciation,
  readingAid,
  symbol,
}: WrittenLetter): PublishedAlphabetLesson["letters"][number] {
  return { audioText, forms, pronunciation, readingAid, symbol };
}

/** What a problem on the whole lesson (`screen: null`) can be about. */
export function pickWholeLesson({
  canDo,
  description,
  summary,
  title,
}: Pick<PublishedAlphabetLesson, "canDo" | "description" | "summary" | "title">) {
  return { canDo, description, summary, title };
}

/** Only the parts a problem names change, so unflagged letters keep their words and audio. */
function applyAlphabetFixes({
  fixed,
  lesson,
  problems,
}: {
  fixed: AlphabetLessonContent;
  lesson: PublishedAlphabetLesson;
  problems: readonly LessonProblem[];
}): PublishedAlphabetLesson {
  const flagged = new Set(problems.flatMap((problem) => problem.screen ?? []));
  const introCount = lesson.intro.length;
  const wholeLesson = problems.some((problem) => problem.screen === null) ? fixed : lesson;

  return {
    ...pickWholeLesson(wholeLesson),
    intro: lesson.intro.map((screen, index) =>
      flagged.has(index) ? (fixed.intro[index] ?? screen) : screen,
    ),
    letters: lesson.letters.map((letter, index) => {
      const fix = fixed.letters[index];
      return flagged.has(introCount + index) && fix ? toPublishedLetter(fix) : letter;
    }),
  };
}

export type FixAlphabetLessonParams = AlphabetTaskParams & {
  lesson: PublishedAlphabetLesson;
  /** `screen` indexes `listAlphabetScreens(lesson)`, or is null for the whole lesson. */
  problems: LessonProblem[];
  words: readonly ReadingWord[];
};

export async function fixAlphabetLesson(params: FixAlphabetLessonParams) {
  const { lesson, problems, words } = params;

  const userPrompt = `${formatLanguages(params)}
${formatReadingWords(words)}

PUBLISHED_LESSON:
${formatPublishedLesson(lesson)}

PROBLEMS:
${formatLessonProblems(problems)}
`;

  const fix = await runAlphabetLessonTask({
    params,
    task: "alphabet-lesson-fix",
    template: `${selectRules({ ...params, lesson: undefined, template: promptTemplate })}\n${fixPrompt}`,
    userPrompt,
  });

  return { ...fix, data: applyAlphabetFixes({ fixed: fix.data, lesson, problems }) };
}
