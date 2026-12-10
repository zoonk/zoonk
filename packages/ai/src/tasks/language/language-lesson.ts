import "server-only";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { isSameLanguage } from "@zoonk/utils/languages";
import { getReadingScripts } from "@zoonk/utils/reading-script";
import { Output, generateText } from "ai";
import { z } from "zod";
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
 * A learner who reads the app in the language they're learning gets definitions instead of
 * translations, and nothing compared with another language. A fix, or adding activities to a
 * published lesson, appends its rules to the writer's.
 */
export function getSystemPrompt({
  addendum,
  learnerLanguage,
  targetLanguage,
}: Pick<LanguageLessonParams, "learnerLanguage" | "targetLanguage"> & {
  addendum?: string;
}): string {
  const sameLanguage = isSameLanguage({ learnerLanguage, targetLanguage });
  const twoScripts = getReadingScripts(targetLanguage).length > 0;

  const writerPrompt = fillRespellingRules({
    learnerLanguage,
    template: selectPromptVariants({
      template: basePrompt,
      variants: { bilingual: !sameLanguage, romanize: !twoScripts, sameLanguage, twoScripts },
    }),
  });

  return fillPromptLanguages({
    learnerLanguage,
    targetLanguage,
    template: addendum ? `${writerPrompt}\n${addendum}` : writerPrompt,
  });
}

/** A tip step is one line on a phone, over the sentence that shows it. */
const TIP_STEP_TARGET = 40;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: a step's line, then its sentence and what goes with it. */
const tipStepSchema = z.object({
  text: aimForCharacters(z.string(), TIP_STEP_TARGET),
  sentence: z.string(),
  translation: z.string(),
  romanization: z.string().nullable(),
  marks: z.array(z.string()),
  mistake: z.string().nullable(),
});
/* oxlint-enable eslint/sort-keys */

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: words come before the sentences that use them, and the tip before its practice and pattern. */
const schema = z.object({
  words: z
    .array(
      z.object({
        word: z.string(),
        translation: z.string(),
        pronunciation: z.string(),
        romanization: z.string().nullable(),
        tip: z.string().nullable(),
        note: z.string().nullable(),
        distractors: z.array(z.string()).min(1),
      }),
    )
    .min(1),
  sentences: z
    .array(
      z.object({
        sentence: z.string(),
        translation: z.string(),
        explanation: z.string(),
        romanization: z.string().nullable(),
        distractors: z.array(z.string()),
        translationDistractors: z.array(z.string()),
        speakingPrompt: z.string().nullable(),
      }),
    )
    .min(1),
  tip: z.object({ title: z.string(), steps: z.array(tipStepSchema).min(2) }),
  practice: z
    .array(
      z.object({
        question: z.string().nullable(),
        template: z.string(),
        answer: z.string(),
        distractors: z.array(z.string()).min(1),
        feedback: z.string(),
      }),
    )
    .min(1),
  patternTable: z
    .object({
      prompt: z.string(),
      modelWord: z.string(),
      modelMeaning: z.string().nullable(),
      newWord: z.string(),
      newMeaning: z.string().nullable(),
      rows: z
        .array(
          z.object({
            label: z.string(),
            labelMeaning: z.string().nullable(),
            model: z.string(),
            answer: z.string(),
            blank: z.boolean(),
          }),
        )
        .min(2),
      choices: z.array(z.string()).min(2),
      explanation: z.string(),
    })
    .nullable(),
  dialogue: z
    .object({
      prompt: z.string(),
      scene: z.string(),
      lines: z
        .array(
          z.object({ speaker: z.enum(["them", "you"]), text: z.string(), translation: z.string() }),
        )
        .min(1),
      replies: z
        .array(
          z.object({
            text: z.string(),
            translation: z.string(),
            isBest: z.boolean(),
            why: z.string(),
          }),
        )
        .min(2),
      explanation: z.string(),
    })
    .nullable(),
  writing: z.object({
    prompt: z.string(),
    answers: z.array(z.string()).min(1),
    keyPoints: z.array(z.string()).min(1),
  }),
  summary: z.array(z.string()).min(1),
});
/* oxlint-enable eslint/sort-keys */

const activitiesSchema = schema.pick({ dialogue: true, patternTable: true });
export const tipSchema = schema.pick({ tip: true });

export type LanguageLessonContent = z.infer<typeof schema>;
export type LanguageLessonActivities = z.infer<typeof activitiesSchema>;
export type LanguageLessonTip = z.infer<typeof tipSchema>;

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
  /** Words taught earlier in the course: reused in sentences, never taught again. */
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
${formatLocalContext({ country: null, language: params.targetLanguage, register: false })}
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

export async function runLanguageLessonTask<TOutput>({
  instructions,
  output,
  params,
  task,
  userPrompt,
}: {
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
    data: result.output,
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
    instructions: getSystemPrompt(params),
    output: schema,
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
  const screens = params.screens.map((screen, index) => ({ screen: index + 1, ...screen }));

  const userPrompt = `${formatLanguageLessonInputs(params)}
LESSON:
${JSON.stringify(params.lesson, null, 1)}

SCREENS:
${JSON.stringify(screens, null, 1)}

PROBLEMS:
${formatLessonProblems(params.problems)}
`;

  return runLanguageLessonTask({
    instructions: getSystemPrompt({ ...params, addendum: fixPrompt }),
    output: schema,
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
};

/** A published lesson's missing pattern table and dialogue, each null where it doesn't fit. */
export async function generateLanguageLessonActivities(params: LanguageLessonActivitiesParams) {
  const userPrompt = `${formatLanguageLessonInputs(params)}
LESSON:
${JSON.stringify(params.lesson, null, 1)}
`;

  return runLanguageLessonTask({
    instructions: getSystemPrompt({ ...params, addendum: activitiesPrompt }),
    output: activitiesSchema,
    params,
    task: "language-lesson-activities",
    userPrompt,
  });
}
