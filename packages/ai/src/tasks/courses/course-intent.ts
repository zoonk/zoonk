import "server-only";
import { classify } from "../../evaluate/classify";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import systemPrompt from "./course-intent.prompt.md";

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

export type CourseIntent = "unsafe" | "exam" | "question" | "learn" | "ambiguous";

export type CourseIntentSchema = { intent: CourseIntent };

export type CourseIntentParams = {
  prompt: string;
  model?: string;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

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
