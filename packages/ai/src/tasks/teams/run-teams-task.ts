import "server-only";
import { type z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { type TASK_WAITS } from "../../task-waits";
import { runObjectTask } from "../_utils/run-object-task";

export type TeamsTaskOptions = {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/**
 * It never sets `libraryInput`, so no provider that trains on prompts can take what a company wrote for its
 * own people.
 */
export async function runTeamsTask<Answer>({
  chain: [defaultModel, ...fallbackModels],
  input,
  options: { analytics, model = defaultModel, reasoning, useFallback = true },
  schema,
  systemPrompt,
  task,
}: {
  chain: readonly [string, ...string[]];
  input: Record<string, string>;
  options: TeamsTaskOptions;
  schema: z.ZodType<Answer>;
  systemPrompt: string;
  task: keyof typeof TASK_WAITS;
}) {
  const userPrompt = formatUntrustedInput(input);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier(task),
    systemPrompt,
    task,
    useFallback,
    userPrompt,
  });

  return { output: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
