import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { formatDataBlock } from "../_utils/data-tables-prompt";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import { type VisualFamily, type WrittenVisual, writtenVisualOf } from "../visuals/visual-schema";
import { type ItemExamFormat } from "./generate-items";
import { visualFamilyRule, withItemRules } from "./item-rules";
import {
  type DrawingRequest,
  GENERATED_ITEM_SCHEMAS,
  type GeneratedItem,
  drawingRequestSchema,
} from "./item-schemas";
import { formatItemSetting } from "./item-setting";
import { formatPastQuestions } from "./past-question-lines";
import { formatUsedSituations } from "./used-situations";
import taskPrompt from "./write-item-set.prompt.md";

/**
 * In the `write-item-set` eval, Terra scored close to Opus at a tenth of the cost (8 Nov 2026), and
 * Gemini Helium's keys were all right (`helium-keys`, 22 Dec 2026). Sonnet 5.5 costs half as much as
 * Helium, but stays a candidate until the owner reads the two blind.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["google/gemini-helium"] as const;

const DEFAULT_OPTION_COUNT = 4;
const MIN_QUESTIONS = 2;
const MAX_QUESTIONS = 5;

type ItemSetFormat = "multipleChoice" | "trueFalse";

const PLAIN_SET_KINDS = ["text", "case"] as const;

/** A set whose questions read a drawing the first call asked for, written in a second call. */
export type ItemSetDrawing = { family: VisualFamily; reading: string };

type ItemSetSkill = {
  name: string;
  description: string;
  level: CourseLevel;
  usedSituations?: readonly string[];
};

export type WriteItemSetParams = {
  practitioner?: boolean;
  /** Two to four skills of one subject. */
  skills: ItemSetSkill[];
  format: ItemSetFormat;
  questionCount: number;
  mockOnly?: boolean;
  language: string;
  /** The country the skills are set in; null is the language's own. */
  country: string | null;
  /** A language exam's sets are written in it. */
  targetLanguage?: string | null;
  examFormat?: ItemExamFormat | null;
  usedTitles?: readonly string[];
  data?: readonly ConfirmedDataTable[];
  /** Passages of the current edition of the guideline the skills rest on, tagged page by page. */
  sources?: string | null;
  drawing?: ItemSetDrawing | null;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** A set's question is about its stimulus, so it shows no support text, chart or picture of its own. */
const SET_SHOWS = { context: true, image: true, visual: true } as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the stimulus comes before its questions, and each question's skill and evidence before the question written from them. */
const SET_QUESTION_SCHEMAS = {
  multipleChoice: GENERATED_ITEM_SCHEMAS.multipleChoice.omit(SET_SHOWS),
  trueFalse: GENERATED_ITEM_SCHEMAS.trueFalse.omit(SET_SHOWS),
} as const satisfies Record<ItemSetFormat, z.ZodObject>;

function setQuestionSchema(format: ItemSetFormat) {
  return z.object({
    skill: z.number().int(),
    evidence: z.string(),
    ...SET_QUESTION_SCHEMAS[format].shape,
  });
}

/**
 * A first call writes a text or case set, or asks for a drawing; a second call writes the set
 * around that drawing. One schema holding every kind of drawing is too large for some providers
 * to compile.
 */
function buildSchema({ data, drawing, format }: WriteItemSetParams) {
  const questions = z.array(setQuestionSchema(format));
  const title = z.string().nullable();

  if (drawing) {
    const visual = writtenVisualOf({ data: Boolean(data?.length), family: drawing.family });
    return z.object({ title, text: z.string(), visual, questions });
  }

  const plainSet = z.object({ kind: z.enum(PLAIN_SET_KINDS), title, text: z.string(), questions });
  return z.object({ set: z.union([plainSet, drawingRequestSchema]) });
}
/* oxlint-enable eslint/sort-keys */

export type WrittenSetQuestion = z.infer<ReturnType<typeof setQuestionSchema>>;

export type WrittenItemSet = {
  kind: "text" | "case" | "chart";
  title: string | null;
  text: string;
  visual: WrittenVisual | null;
  questions: WrittenSetQuestion[];
};

/** What a call wrote: the set, or the drawing a first call asked for. */
export type WrittenItemSetCall = { request: DrawingRequest | null; set: WrittenItemSet | null };

type SetOutput = z.infer<ReturnType<typeof buildSchema>>;

function readOutput(output: SetOutput): WrittenItemSetCall {
  if ("visual" in output) {
    return { request: null, set: { ...output, kind: "chart" } };
  }

  const { set } = output;

  return "reading" in set
    ? { request: set, set: null }
    : { request: null, set: { ...set, visual: null } };
}

export function toSetItem(question: WrittenSetQuestion): GeneratedItem {
  const { evidence: _evidence, skill: _skill, ...item } = question;

  return GENERATED_ITEM_SCHEMAS[item.format].parse({
    ...item,
    context: null,
    image: null,
    visual: null,
  });
}

function formatSkills(skills: readonly ItemSetSkill[]): string {
  return skills
    .map(
      (skill, index) =>
        `${index + 1}. SKILL: ${skill.name}\n   SKILL_DESCRIPTION: ${skill.description}\n   LEVEL: ${skill.level}${formatUsedSituations({ indent: "   ", situations: skill.usedSituations })}`,
    )
    .join("\n");
}

function buildUserPrompt(params: WriteItemSetParams): string {
  const { examFormat, format, language, skills } = params;
  const questionCount = Math.min(Math.max(params.questionCount, MIN_QUESTIONS), MAX_QUESTIONS);

  const optionCount =
    format === "multipleChoice"
      ? `\n    OPTION_COUNT: ${examFormat?.optionCount ?? DEFAULT_OPTION_COUNT}`
      : "";

  const usedTitles = params.usedTitles?.length
    ? `\n    USED_TITLES: ${params.usedTitles.join(" | ")}`
    : "";

  const drawing = params.drawing
    ? `\n    DRAWING: ${params.drawing.family}\n    READING: ${params.drawing.reading}`
    : "";

  return `
    FORMAT: ${format}
    QUESTION_COUNT: ${questionCount}${optionCount}${drawing}
    LANGUAGE: ${getPromptLanguageName({ language, region: params.country })}
${formatItemSetting({ country: params.country, language, seed: skills.map((skill) => skill.name).join(":"), targetLanguage: params.targetLanguage })}
    EXAM: ${examFormat?.name ?? "none"}
    EXAM_STYLE: ${examFormat?.style ?? "none"}${formatPastQuestions(examFormat)}${usedTitles}
    SKILLS:
${formatSkills(skills)}
${formatDataBlock(params.data)}${formatLessonDocuments({ sources: params.sources ?? undefined })}`;
}

/**
 * Shared Library content: the prompt never holds a learner's words. Callers run the set's checks,
 * the item checks and the key check in `@zoonk/core` before storing.
 */
export async function writeItemSet(params: WriteItemSetParams) {
  const {
    analytics,
    format,
    model = defaultModel,
    reasoning,
    serviceTier,
    useFallback = true,
  } = params;

  // The questions share the stimulus's drawing; the prompt's own rules describe it.
  const { drawing } = params;

  const setPrompt = selectPromptVariants({
    template: taskPrompt.replace("{{DRAWING_RULES}}\n", () =>
      drawing ? `${visualFamilyRule(drawing.family).trim()}\n` : "",
    ),
    variants: {
      data: Boolean(params.data?.length),
      drawn: Boolean(drawing),
      noData: !params.data?.length,
      plain: !drawing,
      practitioner: Boolean(params.practitioner),
      usedTitles: Boolean(params.usedTitles?.length),
    },
  });

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.language,
    learnerRegion: params.country,
    targetLanguage: params.targetLanguage ?? undefined,
    template: withItemRules(setPrompt, {
      field: false,
      formats: [format],
      language: params.language,
      languageGoal: Boolean(params.targetLanguage),
      pictures: false,
      sources: Boolean(params.sources),
      usedSituations: params.skills.some((skill) => skill.usedSituations?.length),
    }),
  });

  const userPrompt = buildUserPrompt(params);
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: buildSchema(params) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: !params.mockOnly,
    systemPrompt,
    task: "write-item-set",
  });

  const data = readOutput(result.output);

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
