import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import systemPrompt from "./read-practice-screens.prompt.md";

/**
 * The cheapest that reads as well (24 Dec 2026): on 32 generated practices Luna answered all 64 clear
 * screens at $0.27 per 1k practices, as Haiku 5.5 did, and Flash Lite 63. On this task's eval it found
 * 6 of 7 planted faults and flagged no clear screen. All three missed the seventh, two steps that
 * could come in either order.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what the screen lacks before the answer it leads to. */
const schema = z.object({
  screens: z.array(
    z.object({
      screen: z.number().int(),
      missing: z.string().nullable(),
      picked: z.array(z.string()),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type ReadPracticeScreensParams = {
  /** Each one as words, exactly what it shows and offers. */
  screens: readonly string[];
  /** The practice's own closing line: what the lesson just taught. */
  taught?: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** A cheap model answers each screen seeing only that screen. `screen` counts from 1. */
export async function readPracticeScreens(params: ReadPracticeScreensParams) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;

  const taught = params.taught ? `TAUGHT: ${params.taught}\n\n` : "";

  const userPrompt = `${taught}SCREENS:
${params.screens.map((screen, index) => `<screen number="${index + 1}">\n${screen}\n</screen>`).join("\n")}
`;

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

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
    task: "read-practice-screens",
  });

  const read = result.output.screens.map(({ screen }) => screen).toSorted((a, b) => a - b);

  if (read.length !== params.screens.length || read.some((screen, index) => screen !== index + 1)) {
    throw new Error("The reader didn't answer every practice screen once");
  }

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
