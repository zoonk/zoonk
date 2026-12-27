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
 * On 27 right maps and 62 with a planted mistake, 2 runs each (27 Dec 2026), Muse Ember 1.1 reading
 * the places passed every right map and missed 5 mistakes, all a sea's name moved a little, for
 * $0.17/1k. The picture check (Terra) wrongly stopped 2 right maps and missed 14 mistakes, cities
 * among them, for $2.31. Terra reading the places stopped 8 right maps.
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
