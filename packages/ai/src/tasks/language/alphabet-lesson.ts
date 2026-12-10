import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { type LessonProblem, formatLessonProblems } from "../lesson-writer/format-lesson-plan";
import fixPrompt from "./alphabet-lesson-fix.prompt.md";
import promptTemplate from "./alphabet-lesson.prompt.md";

/**
 * Written once per script and learner language and shared: on 4 cases (8 Nov 2026), Luna scored
 * 9.14 (EN 9.60, PT 8.69) at $2.12/1k against Terra's 9.22 at $8.76/1k. No other family passed the
 * PT floor (Flash 7.94, Sonnet 7.90), so Flash is only an outage route. Fixing a flagged lesson
 * (5 cases × 2, 9 Dec 2026), Luna and Terra scored 10.00 and Flash 9.74, at $0.90, $7.40 and
 * $9.52/1k.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["openai/gpt-6.1-terra", "google/gemini-3.8-flash"] as const;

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

export type GenerateAlphabetLessonParams = {
  targetLanguage: string;
  learnerLanguage: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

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
  params: GenerateAlphabetLessonParams;
  task: string;
  template: string;
  userPrompt: string;
}) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });
  const systemPrompt = fillPromptLanguages({ ...params, letters: "teach", template });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

export async function generateAlphabetLesson(params: GenerateAlphabetLessonParams) {
  return runAlphabetLessonTask({
    params,
    task: "alphabet-lesson",
    template: promptTemplate,
    userPrompt: formatLanguages(params),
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

export type FixAlphabetLessonParams = GenerateAlphabetLessonParams & {
  lesson: PublishedAlphabetLesson;
  /** `screen` indexes `listAlphabetScreens(lesson)`, or is null for the whole lesson. */
  problems: LessonProblem[];
};

export async function fixAlphabetLesson(params: FixAlphabetLessonParams) {
  const { lesson, problems } = params;

  const userPrompt = `${formatLanguages(params)}
PUBLISHED_LESSON:
${formatPublishedLesson(lesson)}

PROBLEMS:
${formatLessonProblems(problems)}
`;

  const fix = await runAlphabetLessonTask({
    params,
    task: "alphabet-lesson-fix",
    template: `${promptTemplate}\n${fixPrompt}`,
    userPrompt,
  });

  return { ...fix, data: applyAlphabetFixes({ fixed: fix.data, lesson, problems }) };
}
