import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import template from "./writing-feedback.prompt.md";

const schema = z.object({ explanation: z.string(), quote: z.string() });

export type WritingFeedbackInput = {
  language: string;
  lesson: string[];
  situation: string;
  prompt: string;
  parts: { label: string; original?: string; sample: string; text: string }[];
};

export function groundedFeedback(input: WritingFeedbackInput, output: unknown) {
  const parsed = schema.safeParse(output);

  if (!parsed.success) {
    return null;
  }

  const quote = parsed.data.quote.trim();
  const explanation = toPlainLine(parsed.data.explanation).trim();

  return explanation &&
    /[\p{L}\p{N}]/u.test(quote) &&
    input.parts.some(({ text }) => text.includes(quote))
    ? { explanation, quote }
    : null;
}

// Across two passes of the 21 writing-feedback walks, Luna grounded all 42 passages and
// corrected all six false claims within the wait budget. Haiku was slower, Gemini strayed off task.
export async function giveWritingFeedback({
  analytics,
  model = "openai/gpt-6-luna",
  reasoning,
  useFallback = true,
  ...input
}: WritingFeedbackInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
}) {
  const systemPrompt = fillPromptLanguages({ learnerLanguage: input.language, template });

  const userPrompt = [
    ...input.lesson,
    input.situation,
    input.prompt,
    ...input.parts.map(({ label, original, sample, text }, index) =>
      [
        label,
        original && `Original: ${original}`,
        `Sample: ${sample}`,
        formatUntrustedInput({ [`ANSWER_${index + 1}`]: text }),
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels: ["anthropic/claude-haiku-5.5"],
    model,
    serviceTier: taskServiceTier("writing-feedback"),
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
    task: "writing-feedback",
  });

  return {
    data: groundedFeedback(input, result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
