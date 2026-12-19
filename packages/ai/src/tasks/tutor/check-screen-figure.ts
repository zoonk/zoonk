import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./check-screen-figure.prompt.md";

const checkSchema = z.object({ contradiction: z.string().nullable() });

const CHECK_SCREEN_FIGURE_MODEL = "openai/gpt-6.1-terra";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

type CheckScreenFigureInput = { figureAtStart: string; language: string; screen: string };

export type CheckScreenFigureParams = CheckScreenFigureInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function buildUserPrompt(input: CheckScreenFigureInput): string {
  return `LANGUAGE: ${getPromptLanguageName({ language: input.language })}

${formatUntrustedInput({ FIGURE_AT_START: input.figureAtStart, SCREEN: input.screen })}`;
}

export async function checkScreenFigure({
  analytics,
  model = CHECK_SCREEN_FIGURE_MODEL,
  useFallback = true,
  ...input
}: CheckScreenFigureParams) {
  const userPrompt = buildUserPrompt(input);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("check-screen-figure"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: checkSchema }),
        prompt: userPrompt,
        providerOptions,
      }),
    systemPrompt,
    task: "check-screen-figure",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
