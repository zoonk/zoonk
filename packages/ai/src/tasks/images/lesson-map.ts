import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { type ImageScene, describeSceneInput } from "./image-scene-schema";
import systemPrompt from "./lesson-map.prompt.md";

/**
 * In the `lesson-map` eval (26 Dec 2026, 14 maps, 4 runs), Muse Ember 1.1 put 55 of 56 right for
 * $0.42/1k. Terra got 52 right for $2.02, Luna 47 for $0.37, Gemini 3.5 Flash Lite 37 for $1.76 and
 * Haiku 5.5 35 for $0.63, mostly by cropping a sea or guessing coordinates it was told to leave out.
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "low" }] as const;

const MAP_COLORS = ["highlight", "yellow", "orange", "green", "teal", "blue", "purple"] as const;

const colorSchema = z.enum(MAP_COLORS).nullable();
const markSchema = z.enum(["dot", "ring"]);

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the model finds the places before it frames them. */
const viewSchema = z.object({
  west: z.number(),
  south: z.number(),
  east: z.number(),
  north: z.number(),
});

const pointSchema = z.object({ latitude: z.number(), longitude: z.number() });

const placeSchema = z.union([
  z.object({ kind: z.literal("area"), codes: z.array(z.string()) }),
  z.object({ kind: z.literal("point"), ...pointSchema.shape, mark: markSchema }),
  z.object({ kind: z.literal("inside"), codes: z.array(z.string()), mark: markSchema }),
  z.object({ kind: z.literal("surface"), ...pointSchema.shape }),
  z.object({ kind: z.literal("edge"), side: z.enum(["top", "bottom", "left", "right"]) }),
  z.object({
    kind: z.literal("legend"),
    sample: z.enum(["area", "border", "dot", "ring", "line", "dashedLine"]),
    color: colorSchema,
  }),
]);

const schema = z.object({
  plan: z.string(),
  view: viewSchema,
  inset: z
    .object({
      codes: z.array(z.string()),
      view: viewSchema,
      corner: z.enum(["topLeft", "topRight", "bottomLeft", "bottomRight"]).nullable(),
    })
    .nullable(),
  everyCountry: z.boolean(),
  areas: z.array(z.object({ codes: z.array(z.string()), color: colorSchema })),
  rivers: z.boolean(),
  routes: z.array(
    z.object({
      points: z.array(pointSchema),
      bySea: z.boolean(),
      arrow: z.boolean(),
      dashed: z.boolean(),
      inInset: z.boolean(),
    }),
  ),
  marks: z.array(z.object({ ...pointSchema.shape, mark: markSchema, inInset: z.boolean() })),
  labels: z.array(z.object({ text: z.string(), place: placeSchema, inInset: z.boolean() })),
});
/* oxlint-enable eslint/sort-keys */

export type LessonMap = z.infer<typeof schema>;
export type MapColor = (typeof MAP_COLORS)[number];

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

/** What a map shows, as codes and coordinates: core draws it from real map data. */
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
    schema,
    serviceTier: taskServiceTier("lesson-map"),
    systemPrompt,
    task: "lesson-map",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
