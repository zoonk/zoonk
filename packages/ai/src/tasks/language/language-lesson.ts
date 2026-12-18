import "server-only";
import { Output, generateText } from "ai";
import { type z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import {
  type Reasoning,
  type ServedSpeed,
  type ServiceTier,
  buildProviderOptions,
} from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type LessonProblem, formatLessonProblems } from "../lesson-writer/format-lesson-plan";
import { fillRespellingRules } from "./_utils/respelling-rules";
import activitiesPrompt from "./language-lesson-activities.prompt.md";
import fixPrompt from "./language-lesson-fix.prompt.md";
import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
  buildActivitiesSchema,
  buildLessonSchema,
  completeConversation,
  completeLesson,
  completePatternTable,
  readLessonShape,
  toWrittenShape,
} from "./language-lesson-schema";
import basePrompt from "./language-lesson.prompt.md";

/**
 * Written once per pair and shared, so quality wins: on 15 cases (8 Nov 2026), Terra scored 8.95
 * (EN 9.18, PT 8.74) at $12.96/1k; Luna at high reasoning scored 8.33 and wrote an English
 * speaker's instructions in Portuguese. Gemini 3.8 Flash (7.36) is below the floor, so it's only an
 * outage route. Gemini 4 Hydrogen scored 7.93 to Terra's 8.84 at $107/1k against $13/1k (18 Nov
 * 2026). Haiku 5.5 (6.75) and Sonnet 5.5 (6.60) scored lower still. On the later steps, twice per
 * case (9 Dec 2026), Flash wrote activities at 7.89 to Terra's 9.34 ($41 against $8/1k, 76 s p50)
 * and fixes at 8.91 to 10.00, every output valid: slow and weaker, but usable while OpenAI is down.
 * Haiku 5.5 wrote activities better (7.95 at $3.18/1k) but failed the fix's schema on all 22 runs.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

/**
 * A fix, or adding activities to a published lesson, appends its rules to the writer's. Adding
 * activities keeps only the rules for the screens it writes.
 */
export function getSystemPrompt({
  addendum,
  learnerLanguage,
  patternTable = true,
  targetLanguage,
  wholeLesson = true,
}: Pick<LanguageLessonParams, "learnerLanguage" | "targetLanguage"> & {
  addendum?: string;
  patternTable?: boolean;
  wholeLesson?: boolean;
}): string {
  const { romanize, sameLanguage } = readLessonShape({ learnerLanguage, targetLanguage });

  const writerPrompt = fillRespellingRules({
    learnerLanguage,
    template: selectPromptVariants({
      template: basePrompt,
      variants: { bilingual: !sameLanguage, patternTable, romanize, sameLanguage, wholeLesson },
    }),
  });

  const fullAddendum = addendum
    ? selectPromptVariants({ template: addendum, variants: { patternTable } })
    : null;

  return fillPromptLanguages({
    learnerLanguage,
    targetLanguage,
    template: fullAddendum ? `${writerPrompt}\n${fullAddendum}` : writerPrompt,
  });
}

export type {
  LanguageLessonActivities,
  LanguageLessonContent,
  LanguageLessonTip,
} from "./language-lesson-schema";

export type LanguageLessonInputs = {
  learnerLanguage: string;
  targetLanguage: string;
  /** A CEFR level ("A2") or band ("A1–A2"). */
  level: string;
  unitTitle: string;
  unitCanDos: string[];
  lessonTitle: string;
  lessonDescription: string;
  lessonCanDo?: string | null;
  /** Words taught earlier in the course: another reading can still be new. */
  knownWords?: string[];
};

export type LanguageLessonParams = LanguageLessonInputs & {
  model?: string;
  serviceTier?: ServiceTier;
  speed?: ServedSpeed;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatList(values: readonly string[] | undefined): string {
  return values && values.length > 0 ? values.map((value) => `- ${value}`).join("\n") : "none";
}

export function formatLanguageLessonInputs(params: LanguageLessonInputs): string {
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
${formatList(params.unitCanDos)}
    LESSON_TITLE: ${params.lessonTitle}
    LESSON_DESCRIPTION: ${params.lessonDescription}
    LESSON_CAN_DO: ${params.lessonCanDo ?? "none"}
    KNOWN_WORDS:
${formatList(params.knownWords)}
  `;
}

export async function runLanguageLessonTask<TOutput, TData>({
  complete,
  instructions,
  output,
  params,
  task,
  userPrompt,
}: {
  complete: (written: TOutput) => TData;
  instructions: string;
  output: z.ZodType<TOutput>;
  params: LanguageLessonParams;
  task: string;
  userPrompt: string;
}) {
  const {
    analytics,
    model = defaultModel,
    reasoning,
    serviceTier,
    speed,
    useFallback = true,
  } = params;

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier,
    speed,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions,
        model,
        output: Output.object({ schema: output }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt: instructions,
    task,
  });

  return {
    data: complete(result.output),
    provenance,
    systemPrompt: instructions,
    usage: result.usage,
    userPrompt,
  };
}

/**
 * Target-language words and sentences are stored once per target language and reused by every
 * pair; everything else belongs to the pair.
 */
export async function generateLanguageLesson(params: LanguageLessonParams) {
  return runLanguageLessonTask({
    complete: completeLesson,
    instructions: getSystemPrompt(params),
    output: buildLessonSchema(readLessonShape(params)),
    params,
    task: "language-lesson",
    userPrompt: formatLanguageLessonInputs(params),
  });
}

export type FixLanguageLessonParams = LanguageLessonParams & {
  lesson: LanguageLessonContent;
  /** The screens the reviewer numbered, in the order learners see them. */
  screens: readonly { kind: string; content: unknown }[];
  /** `screen` indexes `screens`, or is null for the whole lesson. */
  problems: readonly LessonProblem[];
};

/** Returns the whole lesson; the writer may leave it unchanged when it finds a problem isn't real. */
export async function fixLanguageLesson(params: FixLanguageLessonParams) {
  const shape = readLessonShape(params);
  const screens = params.screens.map((screen, index) => ({ screen: index + 1, ...screen }));

  const userPrompt = `${formatLanguageLessonInputs(params)}
LESSON:
${JSON.stringify(toWrittenShape({ lesson: params.lesson, shape }), null, 1)}

SCREENS:
${JSON.stringify(screens, null, 1)}

PROBLEMS:
${formatLessonProblems(params.problems)}
`;

  return runLanguageLessonTask({
    complete: completeLesson,
    instructions: getSystemPrompt({ ...params, addendum: fixPrompt }),
    output: buildLessonSchema(shape),
    params,
    task: "language-lesson-fix",
    userPrompt,
  });
}

export type PublishedLanguageLesson = {
  words: { word: string; translation: string }[];
  sentences: { sentence: string; translation: string }[];
  tip: { title: string; text: string };
};

export type LanguageLessonActivitiesParams = LanguageLessonParams & {
  lesson: PublishedLanguageLesson;
  /** A lesson that has a pattern table keeps it, so only its conversation is written. */
  hasPatternTable: boolean;
};

/**
 * A published lesson's conversation and, when it has none, its pattern table, each null where it
 * doesn't fit.
 */
export async function generateLanguageLessonActivities(params: LanguageLessonActivitiesParams) {
  const patternTable = !params.hasPatternTable;
  const output = buildActivitiesSchema(readLessonShape(params));

  const userPrompt = `${formatLanguageLessonInputs(params)}
LESSON:
${JSON.stringify(params.lesson, null, 1)}
`;

  const instructions = getSystemPrompt({
    ...params,
    addendum: activitiesPrompt,
    patternTable,
    wholeLesson: false,
  });

  const run = { instructions, params, task: "language-lesson-activities", userPrompt };

  if (!patternTable) {
    return runLanguageLessonTask({
      ...run,
      complete: ({ conversation }): LanguageLessonActivities => ({
        conversation: completeConversation(conversation),
        patternTable: null,
      }),
      output: output.pick({ conversation: true }),
    });
  }

  return runLanguageLessonTask({
    ...run,
    complete: (written): LanguageLessonActivities => ({
      conversation: completeConversation(written.conversation),
      patternTable: completePatternTable(written.patternTable),
    }),
    output,
  });
}
