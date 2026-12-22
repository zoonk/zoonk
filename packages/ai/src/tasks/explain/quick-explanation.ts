import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { fitOptions } from "../_utils/fit-options";
import { formatLocalContext } from "../_utils/language-context";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { imageRequestSchema } from "../images/image-request-schema";
import { MAX_CHECK_OPTIONS } from "../lesson-writer/written-lesson-schema";
import chartPrompt from "./quick-explanation-chart.prompt.md";
import companyPrompt from "./quick-explanation-company.prompt.md";
import materialPrompt from "./quick-explanation-material.prompt.md";
import basePrompt from "./quick-explanation.prompt.md";

/**
 * The first screen should show in about 20 seconds. Luna scored 8.68 and Terra 8.89 for eight times
 * the cost, so Terra is the fallback (30 Oct 2026). Since early November Luna's standard tier serves
 * about 95 tokens a second, 15s p50 and 23s p95 here; priority scored the same 8.3 to 8.5 in 9s p50
 * and 12s to 17s p95, at twice the price (11 Nov 2026).
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["openai/gpt-6.1-terra", "google/gemini-3.8-flash"] as const;

const MIN_OPTIONS = 2;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order; the story comes before the check and the ending. */
export const quickCheckSchema = z.object({
  question: z.string(),
  options: z
    .array(z.object({ text: z.string(), isCorrect: z.boolean(), feedback: z.string() }))
    .min(MIN_OPTIONS),
});

export const quickExplanationSchema = z.object({
  title: z.string(),
  description: z.string(),
  screens: z
    .array(z.object({ title: z.string(), text: z.string(), image: imageRequestSchema }))
    .min(1),
  check: quickCheckSchema,
  recap: z.array(z.string()).min(1),
  goFurther: z.object({ overviewCourse: z.string(), relatedQuestions: z.array(z.string()) }),
});

const quickChartSchema = z.object({
  screen: z.number(),
  chart: z.enum(["bar", "line"]),
  title: z.string(),
  categoryLabel: z.string(),
  valueLabel: z.string(),
  unit: z.string().nullable(),
  points: z.array(z.object({ label: z.string(), value: z.string() })),
});

const chartedExplanationSchema = quickExplanationSchema.extend({
  chart: quickChartSchema.nullable(),
});
/* oxlint-enable eslint/sort-keys */

export type QuickExplanation = z.infer<typeof quickExplanationSchema>;

/** The points as the model says the material writes them: claims until core finds them in it. */
export type QuickChart = z.infer<typeof quickChartSchema>;

export type QuickExplanationParams = {
  question: string;
  /** The learner's own page or document, read as text: the explanation stays theirs. */
  material?: string | null;
  /** The plan it opens, on a company's page: the general need and what helps with it. */
  company?: { need: string; products: readonly { line: string; name: string }[] };
  language: string;
  /** The country the content the question comes from is set in; null is the language's own. */
  country: string | null;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function buildSystemPrompt({
  company,
  material,
}: Pick<QuickExplanationParams, "company" | "material">): string {
  return [
    basePrompt,
    ...(material ? [materialPrompt] : []),
    ...(company ? [companyPrompt] : []),
    ...(company && material ? [chartPrompt] : []),
  ].join("\n");
}

function formatInputs({
  company,
  material,
  question,
}: Pick<QuickExplanationParams, "company" | "material" | "question">): string {
  return formatUntrustedInput({
    QUESTION: question,
    ...(company && {
      NEED: company.need,
      PRODUCTS: company.products.map(({ line, name }) => `- ${name}: ${line}`).join("\n"),
    }),
    ...(material && { MATERIAL: material }),
  });
}

export async function generateQuickExplanation({
  analytics,
  company,
  country,
  language,
  material,
  model = defaultModel,
  question,
  reasoning,
  useFallback = true,
}: QuickExplanationParams) {
  const systemPrompt = buildSystemPrompt({ company, material });
  const schema = company && material ? chartedExplanationSchema : quickExplanationSchema;

  const userPrompt = `
    LANGUAGE: ${getPromptLanguageName({ language, region: country })}
${formatLocalContext({ country, language, shared: !material && !company })}

${formatInputs({ company, material, question })}
  `;

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("quick-explanation"),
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
    systemPrompt,
    task: "quick-explanation",
  });

  const output: QuickExplanation & { chart?: QuickChart | null } = result.output;
  const { chart, check, ...story } = output;

  const data = {
    ...story,
    check: { ...check, options: fitOptions(check.options, MAX_CHECK_OPTIONS) },
  };

  return {
    ...(chart && { chart }),
    data,
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
