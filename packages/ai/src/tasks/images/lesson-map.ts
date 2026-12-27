import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { type ImageScene, describeSceneInput } from "./image-scene-schema";
import { type LessonMap, lessonMapSchema } from "./lesson-map-schema";
import systemPrompt from "./lesson-map.prompt.md";

/**
 * In the `lesson-map` eval (26 Dec 2026, 14 maps, 4 runs), Muse Ember 1.1 put 55 of 56 right for
 * $0.42/1k. Terra got 52 right for $2.02, Luna 47 for $0.37, Gemini 3.5 Flash Lite 37 for $1.76 and
 * Haiku 5.5 35 for $0.63, mostly by cropping a sea or guessing coordinates it was told to leave out.
 * With today's prompt and a 15th map, Ember put 59 of 60 right.
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "low" }] as const;

/** The model finds the places in words before it frames them. */
const answerSchema = z.object({ plan: z.string(), ...lessonMapSchema.shape });

export type LessonMapParams = {
  alt?: string | null;
  /** What was wrong with the last map drawn for this scene. */
  corrections?: readonly string[];
  scene: ImageScene;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

export async function generateLessonMap({
  alt,
  analytics,
  corrections,
  model = defaultModel,
  reasoning = defaultReasoning,
  scene,
  useFallback = true,
}: LessonMapParams) {
  const userPrompt = describeSceneInput({ alt, corrections, scene });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: answerSchema,
    serviceTier: taskServiceTier("lesson-map"),
    systemPrompt,
    task: "lesson-map",
    useFallback,
    userPrompt,
  });

  const { plan: _plan, ...data } = result.output;

  return {
    data: data satisfies LessonMap,
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
