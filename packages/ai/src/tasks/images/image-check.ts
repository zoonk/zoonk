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
 * Claude Haiku 5.5 matched Luna on the image-check eval at 1.9s p50 against 3.1s (7 Oct 2026);
 * listing problems first, it passed all 15 good images and caught 12 of 13 bad ones (8 Oct 2026).
 * Over 39 cases × 3 runs without reasoning (11 Dec 2026), GPT-6.1 Terra caught all 60 bad runs
 * and passed 51 of 57 good ones in 2.2s p50. Luna rejected correct numbered diagrams for a pointer
 * on a piece of its part (a canal through a region, a tire for its wheel), passing 46 of 57, and
 * neither a reworded rule nor low reasoning fixed it. Gemini passed every good run but let 3 bad
 * ones through in 7.6s, so it stays last.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6.1-terra", "google/gemini-3.8-flash"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: with thinking off, the model names what fails before it rules on it. */
const schema = z.object({
  problems: z.array(z.string()),
  matchesScene: z.boolean(),
  onStyle: z.boolean(),
  textCorrect: z.boolean(),
});
/* oxlint-enable eslint/sort-keys */

export type ImageCheckVerdict = z.infer<typeof schema> & { passed: boolean };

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
  /** Haiku answers at the standard tier through the gateway either way. */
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
  const userPrompt = [
    `SCENE: ${describeImageScene(scene)}`,
    `ALT: ${alt || "none"}`,
    `LABELS: ${formatLabels({ language, scene })}`,
  ].join("\n");

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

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
