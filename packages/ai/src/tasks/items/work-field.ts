import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./work-field.prompt.md";
import { WORK_FIELDS } from "./work-fields";

/**
 * It runs in the background, so the cheapest model that sorts every case right wins. On 12 cases ×
 * 2 runs (9 Dec 2026), Haiku 5.5, Luna and Flash Lite each sorted all 24, at $0.07, $0.10 and
 * $0.25 per 1k.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["openai/gpt-6-luna", "google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ field: z.enum([...WORK_FIELDS, "none"]) });

export type WorkFieldResult = z.infer<typeof schema>;

type WorkFieldInput = {
  goal: string;
  purpose: "careerChange" | "work";
  /** For a career change, the job they have now. */
  role: string | null;
  tasks: string | null;
  /** For a career change, the job they want. */
  targetRole: string | null;
};

export type WorkFieldParams = WorkFieldInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function buildUserPrompt({ goal, purpose, role, targetRole, tasks }: WorkFieldInput): string {
  return `
    PURPOSE: ${purpose}
    GOAL: ${goal}

${formatUntrustedInput({ ROLE: role ?? "", TARGET_ROLE: targetRole ?? "", TASKS: tasks ?? "" })}
  `;
}

/** `none` when the words name no job clearly enough. */
export async function classifyWorkField({
  analytics,
  model = defaultModel,
  reasoning,
  useFallback = true,
  ...input
}: WorkFieldParams) {
  const userPrompt = buildUserPrompt(input);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("work-field"),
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
    task: "work-field",
  });

  const data: WorkFieldResult = result.output;

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
