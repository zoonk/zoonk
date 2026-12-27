import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./match-file-lessons.prompt.md";

/**
 * Right on every case in the `match-file-lessons` eval, in about a second (27 Dec 2026). Haiku took somebody every
 * textbook names for a neighbor once, and Luna was as right and slower.
 */
const defaultModel = "google/gemini-3.5-flash-lite";
const fallbackModels = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order. */
const schema = z.object({
  topics: z.array(
    z.object({
      topic: z.number().int(),
      isGeneral: z.boolean(),
      lessons: z.array(z.number().int()),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type MatchFileLessons = z.infer<typeof schema>;

export type MatchFileLessonsParams = {
  analytics?: AiGenerationContext;
  grade: string;
  /** Each with what it teaches, in one line. */
  lessons: readonly string[];
  model?: string;
  reasoning?: Reasoning;
  subject: string;
  topics: readonly { name: string; teaches: string }[];
  useFallback?: boolean;
};

const toList = (lines: readonly string[]) =>
  lines.map((line, index) => `${index + 1}. ${line}`).join("\n") || "none";

/**
 * Which of the lessons we have teach what a teacher's file asks for, and which topics are anybody's. It never sees
 * the file. Numbers start at 1.
 */
export async function matchFileLessons({
  analytics,
  grade,
  lessons,
  model = defaultModel,
  reasoning = "low",
  subject,
  topics,
  useFallback = true,
}: MatchFileLessonsParams) {
  const userPrompt = formatUntrustedInput({
    GRADE: grade,
    LESSONS: toList(lessons),
    SUBJECT: subject,
    TOPICS: toList(topics.map(({ name, teaches }) => `[${name}] ${teaches}`)),
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions: buildProviderOptions({
          fallbackModels,
          model,
          serviceTier: taskServiceTier("match-file-lessons"),
          useFallback,
        }),
        reasoning,
      }),
    systemPrompt,
    task: "match-file-lessons",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
