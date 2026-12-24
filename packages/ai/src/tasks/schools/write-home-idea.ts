import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import template from "./write-home-idea.prompt.md";

/** Starts from what drafts the comments it reads. Its own cases haven't run yet. */
const defaultModel = "anthropic/claude-sonnet-5.6";
const fallbackModels = ["openai/gpt-6-luna"] as const;

const schema = z.object({ idea: z.string().nullable() });

export type WriteHomeIdeaSchema = z.infer<typeof schema>;

export type WriteHomeIdeaParams = {
  /** Null where the place doesn't say how old a grade is. */
  age: number | null;
  analytics?: AiGenerationContext;
  /** What teachers wrote and signed, with every name taken out. */
  comments: readonly { subject: string; words: string }[];
  language: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/** One thing to do at home about a child's report, from its comments and nothing else. */
export async function writeHomeIdea({
  age,
  analytics,
  comments,
  language,
  model = defaultModel,
  reasoning = "none",
  useFallback = true,
}: WriteHomeIdeaParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template,
  });

  const userPrompt = formatUntrustedInput({
    ...(age !== null && { AGE: String(age) }),
    COMMENTS: JSON.stringify(comments, null, 1),
  });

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
            serviceTier: taskServiceTier("write-home-idea"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    systemPrompt,
    task: "write-home-idea",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
