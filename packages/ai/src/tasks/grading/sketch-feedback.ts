import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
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
  useFallback = false,
}: {
  abortSignal?: AbortSignal;
  analytics?: AiGenerationContext;
  image: Uint8Array;
  prompt: string;
  relations: string[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
}) {
  const providerOptions = buildProviderOptions({
    fallbackModels: [],
    model,
    serviceTier: taskServiceTier("sketch-feedback"),
    useFallback,
  });

  const userPrompt = [prompt, ...relations.map((item, index) => `${index + 1}. ${item}`)].join(
    "\n",
  );

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        abortSignal,
        instructions: template,
        messages: [
          {
            content: [
              { text: userPrompt, type: "text" },
              { data: image, mediaType: "image/jpeg", type: "file" },
            ],
            role: "user",
          },
        ],
        model,
        output: Output.object({ schema }),
        providerOptions,
        reasoning,
      }),
    systemPrompt: template,
    task: "sketch-feedback",
  });

  return {
    data: result.output,
    provenance,
    systemPrompt: template,
    usage: result.usage,
    userPrompt,
  };
}
