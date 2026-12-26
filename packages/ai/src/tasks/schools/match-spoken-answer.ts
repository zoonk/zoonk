import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./match-spoken-answer.prompt.md";

/** Starts from what looks for danger in a student's words. Its own cases haven't run yet. */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ choice: z.string().nullable() });

export type MatchSpokenAnswerSchema = z.infer<typeof schema>;

export type MatchSpokenAnswerParams = {
  analytics?: AiGenerationContext;
  choices: readonly { key: string; label: string }[];
  model?: string;
  question: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  /** With every name taken out. */
  words: string;
};

/** Which answer someone meant when they said it instead of tapping it. They see it before it's sent. */
export async function matchSpokenAnswer({
  analytics,
  choices,
  model = defaultModel,
  question,
  reasoning = "none",
  useFallback = true,
  words,
}: MatchSpokenAnswerParams) {
  const userPrompt = formatUntrustedInput({
    CHOICES: JSON.stringify(choices),
    QUESTION: question,
    WORDS: words,
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("match-spoken-answer"),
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
    task: "match-spoken-answer",
  });

  const { choice } = result.output;

  return {
    data: { choice: choices.some(({ key }) => key === choice) ? choice : null },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
