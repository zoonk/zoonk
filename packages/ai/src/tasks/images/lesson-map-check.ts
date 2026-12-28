import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { type ImageCheckVerdict, describeImageCheckInput } from "./image-check";
import { type ImageScene } from "./image-scene-schema";
import systemPrompt from "./lesson-map-check.prompt.md";
import { type LessonMap } from "./lesson-map-schema";

/**
 * In its eval, Muse Ember 1.1 reading the places judged every map right for the least. The picture
 * check (Terra) stopped right maps and missed mistakes, all a city moved, and Terra reading the
 * places stopped more right maps.
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "none" }] as const;

const schema = z.object({ problems: z.array(z.string()), right: z.boolean() });

export type LessonMapCheckParams = {
  alt?: string | null;
  analytics?: AiGenerationContext;
  language: string;
  map: LessonMap;
  model?: string;
  reasoning?: Reasoning;
  scene: ImageScene;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

/** Checks the places a map names, since code draws the rest from real map data. */
export async function checkLessonMap({
  alt,
  analytics,
  language,
  map,
  model = defaultModel,
  reasoning = defaultReasoning,
  scene,
  serviceTier,
  useFallback = true,
}: LessonMapCheckParams) {
  const userPrompt = `${describeImageCheckInput({ alt, language, scene })}\nMAP: ${JSON.stringify(map)}`;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "lesson-map-check",
    useFallback,
    userPrompt,
  });

  const { problems, right } = result.output;
  const data: Pick<ImageCheckVerdict, "passed" | "problems"> = { passed: right, problems };
  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
