import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./translate-school-message.prompt.md";

const defaultModel = "google/gemini-3.5-flash-lite";
const fallbackModels = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ options: z.array(z.string()), words: z.string() });

export type TranslateSchoolMessageSchema = z.infer<typeof schema>;

export type TranslateSchoolMessageParams = {
  analytics?: AiGenerationContext;
  /** Where the school is, whose own words a language it speaks has. Null for something every school shares. */
  country: string | null;
  from: string;
  model?: string;
  options: readonly string[];
  reasoning?: Reasoning;
  to: string;
  useFallback?: boolean;
  /** With every name taken out: `⟦0⟧` stands for one. */
  words: string;
};

/** A school's words to a family, or a family's to a school, in the other one's language. */
export async function translateSchoolMessage({
  analytics,
  country,
  from,
  model = defaultModel,
  options,
  reasoning = "none",
  to,
  useFallback = true,
  words,
}: TranslateSchoolMessageParams) {
  const userPrompt = formatUntrustedInput({
    FROM: getPromptLanguageName({ language: from, region: country }),
    OPTIONS: JSON.stringify(options),
    TO: getPromptLanguageName({ language: to, region: country }),
    WORDS: words,
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("translate-school-message"),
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
    task: "translate-school-message",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
