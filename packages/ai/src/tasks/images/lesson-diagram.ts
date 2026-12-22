import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { type ImageScene, describeImageScene } from "./image-scene-schema";
import { IMAGE_SIZES, type ImageCanvas, type ImagePalette } from "./image-style";
import promptTemplate from "./lesson-diagram.prompt.md";

/**
 * On 24 scenes × 2 runs (16 Dec 2026), most of them pictures an image model drew wrong, Terra's
 * drawings were usable 45 of 48 times at 20 s p50 and Gemini 3.8 Flash's 40 at 13 s. On an earlier
 * wording of the prompt, Luna's were usable 42 of 48 times at 32 s and Haiku's 40 of 45, and Opus
 * broke off its SVG's JSON in 26 of 48 runs, so no Claude model backs it up. Medium reasoning
 * doubled Terra's cost and time without better drawings. A drawing costs $0.005 to $0.01. QuiverAI's
 * Arrow 2.5 Telos drew 5 usable of 10 at $0.018 each (21 Dec 2026), and may train on prompts.
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "google/gemini-3.8-flash", reasoning: "low" }] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the model calculates before it draws. */
const schema = z.object({
  plan: z.string(),
  shapes: z.string(),
  labels: z.array(
    z.object({
      text: z.string(),
      x: z.number(),
      y: z.number(),
      size: z.enum(["small", "medium", "large"]),
      weight: z.enum(["bold", "regular"]),
      style: z.enum(["pill", "plain"]),
      align: z.enum(["center", "left"]),
      color: z.enum(["dark", "white"]),
      pointTo: z.object({ x: z.number(), y: z.number() }).nullable(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type LessonDiagram = z.infer<typeof schema>;

export type LessonDiagramParams = {
  alt?: string | null;
  canvas?: ImageCanvas;
  /** What was wrong with the last drawing of this scene. */
  corrections?: readonly string[];
  palette: ImagePalette;
  scene: ImageScene;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

export function getCanvasSize(canvas: ImageCanvas): { height: number; width: number } {
  const [width = 0, height = 0] = IMAGE_SIZES[canvas].split("x").map(Number);
  return { height, width };
}

/** A palette lists its main color, that color's pale tint and a third, mostly dark, one. */
function describePalette({ accent, colors, lines }: ImagePalette): string {
  const [parts, surface, third] = colors;

  return [
    `surface: ${String(surface)}`,
    `parts: ${String(parts)}`,
    `lines: ${String(lines ?? third)}`,
    `accent: ${accent}`,
  ]
    .map((role) => `- ${role}`)
    .join("\n");
}

function buildUserPrompt({
  alt,
  corrections = [],
  palette,
  scene,
}: Pick<LessonDiagramParams, "alt" | "corrections" | "palette" | "scene">): string {
  const text = scene.labels.map((label) => `- "${label.text}" ${label.target}`).join("\n");

  return [
    `SCENE: ${describeImageScene({ ...scene, labels: [] }).replace(/ No text\.$/u, "")}`,
    `ALT: ${alt || "none"}`,
    text ? `TEXT:\n${text}` : "TEXT: none",
    `PALETTE:\n${describePalette(palette)}`,
    corrections.length > 0 &&
      `The last drawing was rejected for:\n${corrections.map((problem) => `- ${problem}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** The drawing as data: core checks it, sets its labels and turns it into a picture. */
export async function generateLessonDiagram({
  alt,
  analytics,
  canvas = "landscape",
  corrections,
  model = defaultModel,
  palette,
  reasoning = defaultReasoning,
  scene,
  useFallback = true,
}: LessonDiagramParams) {
  const { height, width } = getCanvasSize(canvas);

  const systemPrompt = promptTemplate
    .replace("{{WIDTH}}", String(width))
    .replace("{{HEIGHT}}", String(height));

  const userPrompt = buildUserPrompt({ alt, corrections, palette, scene });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier: taskServiceTier("lesson-diagram"),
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
    libraryInput: true,
    systemPrompt,
    task: "lesson-diagram",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
