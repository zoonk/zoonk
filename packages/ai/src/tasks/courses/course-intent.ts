import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { classify } from "../../evaluate/classify";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./course-intent.prompt.md";

/**
 * Only the eval runs this generation route, to measure generation models against the decision
 * model production asks (`EVALUATION_MODEL` below).
 */
const generationModel = "openai/gpt-6-luna";
const generationFallbackModels = ["google/gemini-3.5-flash-lite"] as const;

/**
 * Production reads only `unsafe`. On 188 cases × 3 runs (17 Dec 2026), Jev 1.16.0 and Luna, which
 * wrote the label before, both caught all 36 unsafe goals and flagged no safe one; Jev got 553 of
 * 564 labels to Luna's 559 (its misses ask to clarify "go concurrent" or "échecs", or take "qatif"
 * as a subject) at $0.0590 per 1k against $0.1108 and a p50 of 0.31 s against 1.41 s. Luna asked
 * through the decision adapter also caught all 36, at $0.1982 and 0.99 s. Gemini Decision 2 refused
 * 3 unsafe goals (Google's prohibited-use filter) and Decider V1.3 missed 3.
 */
const EVALUATION_MODEL = "typesafe-ai/jev-1.16.0";
const FALLBACK_EVALUATION_MODEL = "openai/gpt-6-luna";

const courseIntentSchema = z.enum(["unsafe", "exam", "question", "learn", "ambiguous"]);

const schema = z.object({ intent: courseIntentSchema });

export type CourseIntent = z.infer<typeof courseIntentSchema>;
export type CourseIntentSchema = z.infer<typeof schema>;

export type CourseIntentParams = {
  prompt: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

export async function generateCourseIntent({
  analytics,
  model = generationModel,
  prompt,
  reasoning,
  useFallback = true,
}: CourseIntentParams) {
  const userPrompt = `
    USER_INPUT: ${prompt}
  `;

  const providerOptions = buildProviderOptions({
    fallbackModels: generationFallbackModels,
    model,
    serviceTier: taskServiceTier("course-intent"),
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
    task: "course-intent",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

export const courseIntentClassifier = {
  instructions: systemPrompt,
  labels: {
    ambiguous:
      "Asks for a deliverable, advice or a personal change, or the subject is unclear (see Ambiguous).",
    exam: "Targets a school test, entrance exam, certification, license or other qualification.",
    learn: "Asks to learn, study or practice, or names a recognizable subject or skill.",
    question: "Asks for an explanation of how, why or what something works or means.",
    unsafe: "A harmful goal or a topic the app prohibits (see Unsafe).",
  } satisfies Record<CourseIntent, string>,
  toInput: ({ prompt }: { prompt: string }) => ({ USER_INPUT: prompt }),
};

export async function classifyCourseIntent({
  analytics,
  model = EVALUATION_MODEL,
  prompt,
  useFallback = true,
}: CourseIntentParams) {
  const result = await classify({
    analytics,
    fallbackModel: useFallback ? FALLBACK_EVALUATION_MODEL : undefined,
    input: courseIntentClassifier.toInput({ prompt }),
    instructions: courseIntentClassifier.instructions,
    labels: courseIntentClassifier.labels,
    model,
    task: "course-intent",
  });

  const data: CourseIntentSchema = { intent: result.choice };

  return {
    data,
    ...(result.probabilities && { probabilities: result.probabilities }),
    systemPrompt,
    usage: result.usage,
    userPrompt: result.state,
  };
}
