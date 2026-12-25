import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import spokenTemplate from "./spoken-feedback.prompt.md";
import template from "./writing-feedback.prompt.md";

const schema = z.object({
  explanation: z.string(),
  kind: z.enum(["conflict", "revision", "strength"]),
  quote: z.string(),
});

export type WritingFeedbackInput = {
  spoken?: boolean;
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
    ? { explanation, kind: parsed.data.kind, quote }
    : null;
}

// In the `writing-feedback` eval, Luna quoted a real passage and corrected every false claim within
// the wait budget. Haiku and Gemini treated a valid answer as a mistake.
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
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: input.language,
    template: input.spoken ? spokenTemplate : template,
  });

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

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels: ["anthropic/claude-sonnet-5.6"],
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("writing-feedback"),
    systemPrompt,
    task: "writing-feedback",
    useFallback,
    userPrompt,
  });

  return {
    data: groundedFeedback(input, result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
