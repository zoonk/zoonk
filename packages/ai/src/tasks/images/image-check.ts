import "server-only";
import { getLanguageName } from "@zoonk/utils/languages";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import systemPrompt from "./image-check.prompt.md";
import { type ImageScene, describeImageScene } from "./image-scene-schema";

/**
 * A check that misses a wrong picture teaches something false, so catching them comes first. Read by
 * eye, 50 of the 372 pictures in production on 16 Dec 2026 were wrong (a grid labeled "2 blocks"
 * drawing 3, an arrow pointing away from what it names). Over three runs GPT-6.1 Terra caught 95% of
 * them and rejected 4% of the good ones, for $2.26/1k at 2.3 s p50. Claude Haiku 5.5 at high
 * reasoning caught 72% and rejected 2%, for $0.56/1k; without reasoning, as it ran before, it can't
 * count and caught 18%. Gemini 3.8 Flash caught 62% at 7.6 s, so it stays last.
 */
export const defaultModel = "openai/gpt-6.1-terra";
export const defaultReasoning: Reasoning = "none";

export const fallbackModels = [
  { model: "anthropic/claude-haiku-5.5", reasoning: "high" },
  { model: "google/gemini-3.8-flash", reasoning: "low" },
] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: with thinking off, the model names what fails before it rules on it. */
const schema = z.object({
  problems: z.array(z.string()),
  matchesScene: z.boolean(),
  onStyle: z.boolean(),
  textCorrect: z.boolean(),
});
/* oxlint-enable eslint/sort-keys */

export type ImageCheckVerdict = z.infer<typeof schema> & { passed: boolean };

export const IMAGE_CHECK_INSTRUCTIONS: string = systemPrompt;

type ImageCheckInput = {
  alt?: string | null;
  image: { data: Uint8Array; mediaType: string };
  scene: ImageScene;
  language: string;
};

export type ImageCheckParams = ImageCheckInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

function formatLabels({ language, scene }: Pick<ImageCheckInput, "language" | "scene">): string {
  if (scene.labels.length === 0) {
    return "none";
  }

  const labels = scene.labels.map((label) => `"${label.text}"`).join(", ");
  return `${labels} (in ${getLanguageName({ targetLanguage: language, userLanguage: "en" })})`;
}

export function describeImageCheckInput({
  alt,
  language,
  scene,
}: Pick<ImageCheckInput, "alt" | "language" | "scene">): string {
  return [
    `SCENE: ${describeImageScene(scene)}`,
    `ALT: ${alt || "none"}`,
    `LABELS: ${formatLabels({ language, scene })}`,
  ].join("\n");
}

/**
 * Pictures are shown as soon as they're drawn and checked after: a failed one is planned and drawn
 * again once, and a redraw that fails too is taken out of use, except on a lesson's opening scene.
 */
export async function checkLessonImage({
  alt,
  analytics,
  image,
  language,
  model = defaultModel,
  reasoning = defaultReasoning,
  scene,
  serviceTier,
  useFallback = true,
}: ImageCheckParams) {
  const userPrompt = describeImageCheckInput({ alt, language, scene });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        messages: [
          {
            content: [
              { text: userPrompt, type: "text" },
              { data: image.data, mediaType: image.mediaType, type: "file" },
            ],
            role: "user",
          },
        ],
        model,
        output: Output.object({ schema }),
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "image-check",
  });

  const { matchesScene, onStyle, textCorrect } = result.output;

  const data: ImageCheckVerdict = {
    ...result.output,
    passed: matchesScene && onStyle && textCorrect,
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
