import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import template from "./find-file-topics.prompt.md";

const defaultModel = "openai/gpt-6.1-sol";
const fallbackModels = ["google/gemini-4-neon"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order. */
const schema = z.object({
  title: z.string(),
  topics: z.array(
    z.object({
      title: z.string(),
      canDo: z.string(),
      item: z.number().int().nullable(),
      name: z.string(),
      onlyHere: z.string().nullable(),
      quote: z.string(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type FileTopics = z.infer<typeof schema>;

export type FindFileTopicsParams = {
  analytics?: AiGenerationContext;
  file: string;
  grade: string;
  items: readonly string[];
  language: string;
  model?: string;
  reasoning?: Reasoning;
  subject: string;
  useFallback?: boolean;
};

/** What a teacher's own file can teach. It may be anything they typed, so no provider may train on it. */
export async function findFileTopics({
  analytics,
  file,
  grade,
  items,
  language,
  model = defaultModel,
  reasoning = "low",
  subject,
  useFallback = true,
}: FindFileTopicsParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template,
  });

  const userPrompt = [
    `SUBJECT: ${subject}`,
    `GRADE: ${grade}`,
    `ITEMS:\n${items.map((item, index) => `${index + 1}. ${item}`).join("\n") || "none"}`,
    `FILE:\n${file}`,
  ].join("\n\n");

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
            serviceTier: taskServiceTier("find-file-topics"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    libraryInput: false,
    systemPrompt,
    task: "find-file-topics",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
