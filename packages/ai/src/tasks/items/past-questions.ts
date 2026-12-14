import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { type GeneratedItem, UNDRAWN_ITEM_SCHEMAS } from "./item-schemas";
import systemPrompt from "./past-questions.prompt.md";

/**
 * The answer must copy papers exactly. On 5 cases (8 Nov 2026), two of them whole real papers as
 * the parser reads them, Luna scored 9.08 at $1.93/1k and Gemini 3.8 Flash 8.98 at $41.98/1k. Read
 * blind, Luna won 2 and tied 3: on Enem 2023 it restored the spaces the parser drops between words,
 * which Flash copied into every question. On the first 3 cases Haiku 5.5 also copied every question
 * with the right key (9.58).
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.8-flash"] as const;

const DEFAULT_COUNT = 10;
const MAX_COUNT = 20;
const DEFAULT_OPTION_COUNT = 5;

/** A whole exam day fits; anything longer is cut, and its questions wait for another call. */
const MAX_PAPER_LENGTH = 200_000;

export type PastQuestionFormat = "multipleChoice" | "trueFalse";

/**
 * A copy draws nothing: a question whose answer needs a figure is left out, and asking for a
 * picture marks one. The six kinds of drawing put the schema at 17 union fields, over the 16
 * Claude Sonnet and Opus accept, and cost input on every paper.
 */
/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: where the question is from comes before the copy. */
function questionSchema(format: PastQuestionFormat) {
  return z.object({
    number: z.string(),
    citation: z.string(),
    skill: z.number().int(),
    item: UNDRAWN_ITEM_SCHEMAS[format],
  });
}
/* oxlint-enable eslint/sort-keys */

export type PastQuestion = Omit<z.infer<ReturnType<typeof questionSchema>>, "item"> & {
  item: Extract<GeneratedItem, { format: PastQuestionFormat }>;
};

export type ExtractPastQuestionsParams = {
  exam: string;
  format: PastQuestionFormat;
  language: string;
  /** The exam's country, for the variety of `language` the added feedback is written in. */
  country?: string | null;
  optionCount?: number | null;
  count?: number;
  /** Numbered from 1 in this order. */
  skills: { name: string; description: string }[];
  paper: { title: string; text: string };
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatSkills(skills: ExtractPastQuestionsParams["skills"]): string {
  return skills
    .map((skill, index) => `${index + 1}. ${skill.name}: ${skill.description}`)
    .join("\n");
}

function buildUserPrompt(params: ExtractPastQuestionsParams): string {
  return `
    EXAM: ${params.exam}
    LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}
    FORMAT: ${params.format}
    OPTION_COUNT: ${params.optionCount ?? DEFAULT_OPTION_COUNT}
    COUNT: ${Math.min(params.count ?? DEFAULT_COUNT, MAX_COUNT)}
    SKILLS:
${formatSkills(params.skills)}

${formatUntrustedInput({
  PAPER: `${params.paper.title}\n\n${params.paper.text.slice(0, MAX_PAPER_LENGTH)}`,
})}
  `;
}

/**
 * The caller decides whether a paper may be quoted at all, and code checks every quoted part
 * against the paper before anything is stored.
 */
export async function extractPastQuestions(params: ExtractPastQuestionsParams) {
  const { analytics, format, model = defaultModel, reasoning, useFallback = true } = params;
  const userPrompt = buildUserPrompt(params);
  const schema = z.object({ questions: z.array(questionSchema(format)) });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("past-questions"),
    useFallback,
  });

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
    task: "past-questions",
  });

  const questions: PastQuestion[] = result.output.questions.map((question) => ({
    ...question,
    item: { ...question.item, visual: null },
  }));

  return { data: { questions }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
