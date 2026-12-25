import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import template from "./sketch-feedback.prompt.md";

const schema = z.object({
  present: z.array(z.boolean()),
  subject: z.enum(["drawing", "blank", "unreadable", "unrelated"]),
});

export type SketchEvidence = z.infer<typeof schema>;

export async function inspectSketch({
  abortSignal,
  analytics,
  image,
  prompt,
  relations,
  model = "openai/gpt-6-luna",
  reasoning,
}: {
  abortSignal?: AbortSignal;
  analytics?: AiGenerationContext;
  image: Uint8Array;
  prompt: string;
  relations: string[];
  model?: string;
  reasoning?: Reasoning;
}) {
  const userPrompt = [prompt, ...relations.map((item, index) => `${index + 1}. ${item}`)].join(
    "\n",
  );

  const { provenance, result } = await runObjectTask({
    abortSignal,
    analytics,
    fallbackModels: [],
    file: { data: image, mediaType: "image/jpeg" },
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("sketch-feedback"),
    systemPrompt: template,
    task: "sketch-feedback",
    useFallback: false,
    userPrompt,
  });

  return {
    data: result.output,
    provenance,
    systemPrompt: template,
    usage: result.usage,
    userPrompt,
  };
}
