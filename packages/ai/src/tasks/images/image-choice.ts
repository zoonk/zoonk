import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { defaultModel, defaultReasoning, fallbackModels } from "./image-check";
import systemPrompt from "./image-choice.prompt.md";

export const letters = ["A", "B", "C", "D"] as const;

const schema = z.object({ feature: z.string(), pick: z.enum([...letters, "unclear"]) });

export async function readPictureChoices({
  analytics,
  images,
  question,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: {
  analytics?: AiGenerationContext;
  images: { data: Uint8Array; mediaType: string }[];
  question: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
}) {
  const { result, provenance } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        messages: [
          {
            content: [
              { text: question, type: "text" },
              ...images.flatMap(({ data, mediaType }, index) => [
                { text: letters[index] ?? "", type: "text" as const },
                { data, mediaType, type: "file" as const },
              ]),
            ],
            role: "user",
          },
        ],
        model,
        output: Output.object({ schema }),
        providerOptions: buildProviderOptions({
          fallbackModels,
          model,
          reasoning,
          serviceTier: taskServiceTier("image-choice"),
          useFallback,
        }),
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "image-choice",
  });

  return {
    data: result.output,
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt: question,
  };
}
