import "server-only";
import { Output, generateText } from "ai";
import { type z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { type TASK_WAITS } from "../../task-waits";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";

export type TeamsTaskOptions = {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/**
 * One call over what a company wrote for its own people. It never sets `libraryInput`, so no provider that trains
 * on prompts can take it.
 */
export async function runTeamsTask<Answer>({
  chain: [defaultModel, ...fallbackModels],
  input,
  options: { analytics, model = defaultModel, reasoning, useFallback = true },
  schema,
  systemPrompt,
  task,
}: {
  /** The model that does it, then the ones that take over when it can't. */
  chain: readonly [string, ...string[]];
  input: Record<string, string>;
  options: TeamsTaskOptions;
  schema: z.ZodType<Answer>;
  systemPrompt: string;
  task: keyof typeof TASK_WAITS;
}) {
  const userPrompt = formatUntrustedInput(input);

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier: taskServiceTier(task),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task,
  });

  failFilteredAnswer(result);
  return { output: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
