import "server-only";
import { getBaseLanguage, isWrittenWithoutSpaces } from "@zoonk/utils/languages";
import { type z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServedSpeed, type ServiceTier } from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { toBullets } from "../_utils/to-bullets";
import { type LessonProblem, formatLessonProblems } from "../lesson-writer/format-lesson-plan";
import { fillRespellingRules } from "./_utils/respelling-rules";
import {
  completeConversation,
  completeLesson,
  completePatternTable,
  toWrittenShape,
} from "./complete-language-lesson";
import activitiesPrompt from "./language-lesson-activities.prompt.md";
import fixPrompt from "./language-lesson-fix.prompt.md";
import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
  buildActivitiesSchema,
  buildLessonSchema,
  readLessonShape,
} from "./language-lesson-schema";
import { readStageRules } from "./language-lesson-stage";
import basePrompt from "./language-lesson.prompt.md";

/**
 * Written once per pair and shared, so quality wins: Terra scored highest in the `language-lesson`
 * eval. Gemini 3.8 Flash is slower and below the floor, so it only covers an OpenAI outage; Haiku
 * 5.5 failed the fix's schema on every run.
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
  planned = false,
  targetLanguage,
  wholeLesson = true,
  ...place
}: Pick<
  LanguageLessonParams,
  "firstLesson" | "learnerLanguage" | "level" | "scene" | "targetLanguage"
> & {
  addendum?: string;
  patternTable?: boolean;
  /** Whether the call plans the lesson too, writing its exchange first. */
  planned?: boolean;
  wholeLesson?: boolean;
}): string {
  const shape = readLessonShape({ learnerLanguage, targetLanguage, ...place });

  const { picksWrongOptions, romanize, romanizeLines, sameLanguage, scene, stage, usesTiles } =
    shape;

  // The rules for one lesson's own screens, which a scene and additions to a published one don't have.
  const teaches = wholeLesson && !scene;

  const template = selectPromptVariants({
    template: basePrompt,
    variants: {
      basic: stage === "basic",
      bilingual: !sameLanguage,
      chats: !wholeLesson || usesTiles,
      first: stage === "first",
      independent: stage === "independent",
      kana: stage === "first" && getBaseLanguage(targetLanguage) === "ja",
      opening: place.firstLesson === 1,
      patternTable: patternTable && !wholeLesson,
      picksWrongOptions,
      planned: planned && (picksWrongOptions || scene),
      proficient: stage === "proficient",
      reads: teaches && !picksWrongOptions,
      romanize,
      romanizeLines,
      sameLanguage,
      scene: wholeLesson && scene,
      spacedOut: picksWrongOptions && isWrittenWithoutSpaces(targetLanguage),
      teaches,
      wholeLesson,
      writes: shape.writes,
    },
  });

  const writerPrompt = fillRespellingRules({
    learnerLanguage,
    template: template
      .replaceAll("{{MAX_TILES}}", String(shape.maxTiles))
      .replaceAll("{{MAX_SAID_WORDS}}", String(shape.maxSaidWords)),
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
  /** 1 to 5 for the lessons that open a beginner course; null for every other lesson. */
  firstLesson?: number | null;
  /**
   * What the chapter's earlier lessons showed, the only earlier forms a beginner builds with: a
   * learner's own path may have skipped or moved any other chapter.
   */
  chapterLines?: string[];
  chapterWords?: string[];
  /** The new words of the lesson just before it in the chapter, which this one brings back. */
  lastWords?: string[];
  /** The lesson that closes its chapter: its whole situation, with nothing new. */
  scene?: boolean;
  /** Words the level's earlier chapters taught: another reading can still be new. */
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

function formatList(name: string, values: readonly string[]): string {
  return `    ${name}:\n${toBullets(values)}`;
}

function formatTaughtBefore(params: LanguageLessonInputs): string {
  const { picksWrongOptions, stage } = readStageRules(params);

  const {
    chapterLines = [],
    chapterWords = [],
    firstLesson,
    knownWords = [],
    lastWords = [],
    scene,
  } = params;

  const older = scene ? chapterWords : chapterWords.filter((word) => !lastWords.includes(word));

  return [
    ...(firstLesson ? [`    LESSON_NUMBER: ${firstLesson}`] : []),
    ...(scene ? [] : [formatList("LAST_LESSON_WORDS", lastWords)]),
    formatList("CHAPTER_WORDS", older),
    ...(picksWrongOptions || scene ? [formatList("CHAPTER_LINES", chapterLines)] : []),
    ...(stage === "first" ? [] : [formatList("KNOWN_WORDS", knownWords)]),
  ].join("\n");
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
${toBullets(params.unitCanDos)}
    LESSON_TITLE: ${params.lessonTitle}
    LESSON_DESCRIPTION: ${params.lessonDescription}
    LESSON_CAN_DO: ${params.lessonCanDo ?? "none"}
${formatTaughtBefore(params)}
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

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: output,
    serviceTier,
    speed,
    systemPrompt: instructions,
    task,
    useFallback,
    userPrompt,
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
    instructions: getSystemPrompt({ ...params, planned: true }),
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
    output: buildLessonSchema(shape, { planned: false }),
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
 * doesn't fit. A course's opening
 * lessons and a chapter's scene take both by the rules of the rest of their level.
 */
export async function generateLanguageLessonActivities({
  firstLesson: _opening,
  scene: _scene,
  ...params
}: LanguageLessonActivitiesParams) {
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
