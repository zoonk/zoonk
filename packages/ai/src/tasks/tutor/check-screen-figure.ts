import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./check-screen-figure.prompt.md";

const checkSchema = z.object({
  contradiction: z.string().nullable(),
  givesAway: z.string().nullable(),
});

export type ScreenFigureCheck = z.infer<typeof checkSchema>;

/**
 * On the check-screen-figure eval (18 Dec 2026, 6 cases x 2 runs: the web walk's tissue outlines
 * drawn as two equal circles with a cut slider, swapped values, a context that shows a move's
 * result, and honest figures of each), Terra labeled all 12 right at $2.84/1k with a 1.8 s p50,
 * Gemini 3.8 Flash all 12 at $7.63/1k and 7.3 s, and GPT-6 Luna 11, sending back an honest figure.
 */
const CHECK_SCREEN_FIGURE_MODEL = "openai/gpt-6.1-terra";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

export type CheckScreenFigureInput = {
  /** The decision the screen comes before, with its sound move marked; null after it or in a lesson with none. */
  decision: string | null;
  figureAtStart: string;
  language: string;
  /** What the lesson teaches after the decision, which a figure before it must not show. */
  laterIdeas: string | null;
  /** Only a public lesson's text may reach a provider that trains on prompts. */
  libraryInput: boolean;
  screen: string;
};

export type CheckScreenFigureParams = CheckScreenFigureInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function buildUserPrompt(input: CheckScreenFigureInput): string {
  return `LANGUAGE: ${getPromptLanguageName({ language: input.language })}

${formatUntrustedInput({
  DECISION: input.decision ?? "",
  FIGURE_AT_START: input.figureAtStart,
  LATER_IDEAS: input.laterIdeas ?? "",
  SCREEN: input.screen,
})}`;
}

/**
 * Whether a figure drawn again for a public lesson screen agrees with the lesson at its start, and,
 * on a screen before a decision, keeps the decision open. Core sends what it finds to the drawing's
 * fix round.
 */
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
    libraryInput: input.libraryInput,
    systemPrompt,
    task: "check-screen-figure",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
