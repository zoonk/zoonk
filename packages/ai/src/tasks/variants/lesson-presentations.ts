import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import formPrompt from "./lesson-form.prompt.md";
import worldPrompt from "./world-take.prompt.md";

const instructions = {
  scene: "Return {scene:string} with a literal example from this screen.",
  table: "Return {headings:string[],rows:string[][]} with matching columns. Keep cells short.",
  workedSteps:
    "Return {steps:string[]} with at least two short worked steps, one operation per line.",
} as const;

type Options = { analytics?: AiGenerationContext; model?: string; useFallback?: boolean };

async function write<T>({
  analytics,
  // Vectors comparison (2026-12-18): Luna and Haiku passed all three proofs. Luna cost less
  // across the diagram, table and football take. Flash Lite lost the number slots.
  model = "openai/gpt-6-luna",
  useFallback = true,
  schema,
  systemPrompt,
  userPrompt,
  task,
}: Options & {
  schema: z.ZodType<T>;
  systemPrompt: string;
  userPrompt: string;
  task: "lesson-form" | "world-take";
}) {
  const providerOptions = buildProviderOptions({
    fallbackModels: ["anthropic/claude-haiku-5.5"],
    model,
    serviceTier: taskServiceTier(task),
    useFallback,
  });

  const { result, provenance } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
      }),
    systemPrompt,
    task,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

export function generateLessonForm({
  form,
  brief,
  text,
  ...options
}: Options & { form: keyof typeof instructions; brief: string; text: string }) {
  return write({
    ...options,
    schema: z.object({ basis: z.string(), content: z.string().nullable() }),
    systemPrompt: `${formPrompt}\n${instructions[form]}`,
    task: "lesson-form",
    userPrompt: JSON.stringify({ brief, form, text }),
  });
}

export function generateWorldTake({
  world,
  text,
  scales,
  ...options
}: Options & { world: string; text: string; scales: number[] }) {
  return write({
    ...options,
    schema: z.object({ line: z.string().nullable(), scale: z.number() }),
    systemPrompt: worldPrompt,
    task: "world-take",
    userPrompt: JSON.stringify({ scales, text, world }),
  });
}
