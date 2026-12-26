import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./student-danger.prompt.md";

/** Starts from what grades the same typed answers. No comparison has run on its own cases yet. */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ needsPerson: z.boolean() });

export type StudentDangerSchema = z.infer<typeof schema>;

export type StudentDangerParams = {
  analytics?: AiGenerationContext;
  model?: string;
  question: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  words: string;
};

/**
 * A second net under what a student wrote, only where a model already reads it. It names no danger and
 * scores nobody: it says whether a person should read the words.
 */
export async function checkStudentDanger({
  analytics,
  model = defaultModel,
  question,
  reasoning = "none",
  useFallback = true,
  words,
}: StudentDangerParams) {
  const userPrompt = formatUntrustedInput({ QUESTION: question, STUDENT_WORDS: words });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("student-danger"),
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
    task: "student-danger",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
