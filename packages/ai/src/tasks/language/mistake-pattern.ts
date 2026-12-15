import "server-only";
import { isSameLanguage } from "@zoonk/utils/languages";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { normalizeMistakePattern } from "./mistake-pattern-rules";
import promptTemplate from "./mistake-pattern.prompt.md";

/**
 * On 8 cases × 4 runs, Luna and Haiku delivered 24/24 expected drills and left all 4 unrelated
 * sets alone. Flash Lite 3.5 missed 9 drills. Luna stays first at $0.46 per 1k against Haiku's
 * $1.17 at standard rates. See eval-results/outputs/mistake-pattern for Luna and Flash Lite
 * (10 Dec 2026) and eval-results/fallbacks/mistake-pattern for Haiku (13 Dec 2026).
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const MIN_DRILL_OPTIONS = 2;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the verdict and the mistakes that show it come before the rule and the drill. */
const drillQuestionSchema = z.object({
  sentence: z.string(),
  answer: z.string(),
  translation: z.string(),
  options: z.array(z.string()).min(MIN_DRILL_OPTIONS),
  feedback: z.string(),
});

const schema = z.object({
  kind: z.enum(["pattern", "typos", "none"]),
  mistakeNumbers: z.array(z.number().int()),
  title: z.string(),
  rule: z.string(),
  contrast: z.array(z.object({ label: z.string(), example: z.string() })),
  drill: z.array(drillQuestionSchema),
});
/* oxlint-enable eslint/sort-keys */

/** A learner reading the language they learn has no translation to read under a drill sentence. */
const sameLanguageSchema = schema.extend({
  drill: z.array(drillQuestionSchema.omit({ translation: true })),
});

export type FindMistakePatternSchema = z.infer<typeof schema>;

type DrillQuestion = FindMistakePatternSchema["drill"][number];

type WrittenMistakePattern = Omit<FindMistakePatternSchema, "drill"> & {
  drill: (Omit<DrillQuestion, "translation"> & { translation?: string })[];
};

type LanguageMistake = { question: string; answer: string; correctAnswer: string; format: string };

export type FindMistakePatternParams = {
  /** 3 to 20 recent mistakes, newest first. Answers are untrusted input. */
  mistakes: LanguageMistake[];
  targetLanguage: string;
  learnerLanguage: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatMistake(mistake: LanguageMistake, index: number): string {
  return [
    `${index + 1}. (${mistake.format}) ${mistake.question}`,
    `   Learner answered: ${mistake.answer}`,
    `   Correct answer: ${mistake.correctAnswer}`,
  ].join("\n");
}

function buildUserPrompt(params: FindMistakePatternParams): string {
  const mistakes = params.mistakes.map((mistake, index) => formatMistake(mistake, index));
  return formatUntrustedInput({ MISTAKES: mistakes.join("\n") });
}

export async function findMistakePattern(params: FindMistakePatternParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const sameLanguage = isSameLanguage(params);
  const output: z.ZodType<WrittenMistakePattern> = sameLanguage ? sameLanguageSchema : schema;

  const systemPrompt = fillPromptLanguages({
    ...params,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: { bilingual: !sameLanguage, sameLanguage },
    }),
  });

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("mistake-pattern"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: output }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "mistake-pattern",
  });

  const pattern = result.output;

  const data = normalizeMistakePattern({
    mistakeCount: params.mistakes.length,
    pattern: {
      ...pattern,
      drill: pattern.drill.map((question) => ({
        ...question,
        translation: question.translation ?? "",
      })),
    },
    sameLanguage,
  });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
