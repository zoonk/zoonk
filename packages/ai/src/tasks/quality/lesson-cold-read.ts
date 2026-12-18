import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./lesson-cold-read.prompt.md";

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what the reader sees before what they'd do. */
const coldReadSchema = z.object({
  object: z.string(),
  task: z.string(),
  firstMove: z.string().nullable(),
  enoughToAct: z.boolean(),
  missing: z.string().nullable(),
  answer: z.string().nullable(),
  decidedBy: z.string().nullable(),
  giveaway: z.string().nullable(),
});
/* oxlint-enable eslint/sort-keys */

export type ColdRead = z.infer<typeof coldReadSchema>;

/** A screen as the learner sees it, with every answer key, reason and feedback removed. */
export type ColdReadScreen = { kind: string; content: unknown };

export type ReadColdParams = {
  language: string;
  readSoFar: readonly ColdReadScreen[];
  screen: ColdReadScreen;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function normalizeOption(text: string): string {
  return text.trim().replaceAll(/\s+/gu, " ").toLowerCase();
}

export function matchesColdReadKey(answer: string, key: string): boolean {
  return normalizeOption(answer) === normalizeOption(key);
}

function formatScreens(screens: readonly ColdReadScreen[]): string {
  return screens.length === 0
    ? "none: this is the lesson's first screen"
    : JSON.stringify(
        screens.map((screen, index) => ({ screen: index + 1, ...screen })),
        null,
        1,
      );
}

/**
 * A newcomer's read runs once per acting screen, so it takes a cheaper tier than the review: on the
 * pipeline eval's first situation lesson (18 Dec 2026) GPT-6 Astra's reads cost $0.27 a lesson
 * against $0.11 for the whole review. On the `lesson-cold-read` eval (30 acting screens of real
 * situation lessons with planted unexplained terms and cases moved off their screen, 18 Dec 2026),
 * Terra labeled 59 of 60 runs right at $3.78/1k, Gemini 3.8 Flash 54 at $4.72/1k and GPT-6 Luna 53
 * at $0.43/1k, both missing a quarter of the planted defects; Sonnet 5.5 (26/30, $9.65/1k), Flash
 * Lite (24/30) and Haiku 5.5 (21/30) did worse on one run.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["google/gemini-3.8-flash", "anthropic/claude-sonnet-5.5"] as const;

/**
 * A newcomer's read of one acting screen, given only what came before it: whether they could act,
 * and the move they'd pick without the key. Never sees the plan, other lessons or later screens.
 */
export async function readCold(params: ReadColdParams) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const userPrompt = `LANGUAGE: ${getPromptLanguageName({ language: params.language })}
READ_SO_FAR:
${formatScreens(params.readSoFar)}
SCREEN:
${JSON.stringify(params.screen, null, 1)}
`;

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: coldReadSchema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "lesson-cold-read",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
