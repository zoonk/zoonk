import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { fitOptions } from "../_utils/fit-options";
import { formatLocalContext } from "../_utils/language-context";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import { imageRequestSchema } from "../images/image-request-schema";
import { MAX_CHECK_OPTIONS } from "../lesson-writer/written-lesson-schema";
import materialPrompt from "./quick-explanation-material.prompt.md";
import basePrompt from "./quick-explanation.prompt.md";

/**
 * The first screen should show in about 20 seconds. Luna scored close to Terra for a fraction of
 * the cost, so Terra is the fallback. Luna runs at priority: it scores the same as at the standard
 * tier, which is too slow here.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["openai/gpt-6.1-terra", "google/gemini-3.8-flash"] as const;

const MIN_OPTIONS = 2;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order; the story comes before the check and the ending. */
const quickCheckSchema = z.object({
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
/* oxlint-enable eslint/sort-keys */

export type QuickExplanation = z.infer<typeof quickExplanationSchema>;

export type QuickExplanationParams = {
  question: string;
  /** The learner's own page or document, read as text: the explanation stays theirs. */
  material?: string | null;
  language: string;
  /** The country the content the question comes from is set in; null is the language's own. */
  country: string | null;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

export async function generateQuickExplanation({
  analytics,
  country,
  language,
  material,
  model = defaultModel,
  question,
  reasoning,
  useFallback = true,
}: QuickExplanationParams) {
  const systemPrompt = [basePrompt, ...(material ? [materialPrompt] : [])].join("\n");

  const userPrompt = `
    LANGUAGE: ${getPromptLanguageName({ language, region: country })}
${formatLocalContext({ country, language, shared: !material })}

${formatUntrustedInput({ QUESTION: question, ...(material && { MATERIAL: material }) })}
  `;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema: quickExplanationSchema,
    serviceTier: taskServiceTier("quick-explanation"),
    systemPrompt,
    task: "quick-explanation",
    useFallback,
    userPrompt,
  });

  const { check, ...story } = result.output;

  const data = {
    ...story,
    check: { ...check, options: fitOptions(check.options, MAX_CHECK_OPTIONS) },
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
