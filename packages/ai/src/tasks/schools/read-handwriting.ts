import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failUnfinishedAnswer } from "../_utils/filtered-answer";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./read-handwriting.prompt.md";

/** Both read pictures and have a provider that keeps nothing. No comparison has run on children's pages yet. */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ text: z.string() });

export type HandwritingSchema = z.infer<typeof schema>;

export type HandwritingParams = {
  analytics?: AiGenerationContext;
  image: { data: Uint8Array; mediaType: string };
  language: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/** The words of a handwritten page, for the student who wrote it to correct. */
export async function readHandwriting({
  analytics,
  image,
  language,
  model = defaultModel,
  reasoning = "low",
  useFallback = true,
}: HandwritingParams) {
  const userPrompt = `The page is in ${getPromptLanguageName({ language })}.`;

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          messages: [
            {
              content: [
                { text: userPrompt, type: "text" },
                { data: image.data, mediaType: image.mediaType, type: "file" },
              ],
              role: "user",
            },
          ],
          model,
          output: Output.object({ schema }),
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier: taskServiceTier("read-handwriting"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task: "read-handwriting",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
