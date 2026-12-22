import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { type ImageGenerationQuality, buildImageProviderOptions } from "../../provider-options";
import { generateImageWithSafetyRetry } from "../_utils/generate-image-with-safety-retry";
import {
  MIND_MAP_IMAGE_TEMPLATE,
  MIND_MAP_STYLE_VERSION,
  buildMindMapImagePrompt,
  formatMindMapImageContent,
} from "./mind-map-image-prompt";
import { type MindMapStructure } from "./mind-map-schema";

/**
 * Muse Image 2.0 lettered every word right on 24 of 24 maps in our ten languages, read by
 * production's check, in 5.4 s on average at $0.01 each (21 Dec 2026). GPT Image 2.5 Flare, the
 * default before, took 12 s at the same price and misspelled a word on 3 of 27. Two rounds of blind
 * readers split 10 to 7 for Muse with 9 ties, no serious fault held up on either side, and the owner
 * found them about the same (22 Dec 2026), so the faster one draws
 * (comparisons `mind-map-image/muse-image-2-0` and `muse-image-2-0-second-read`).
 */
const defaultModel = "meta/muse-image-2.0";

/** For OpenAI models only: Muse takes no quality. */
const DEFAULT_QUALITY: ImageGenerationQuality = "low";

/** Square, the size main draws icons at: the small print reads when the learner zooms in. */
const IMAGE_SIZE = "1024x1024";

export type MindMapImageParams = {
  structure: MindMapStructure;
  language: string;
  corrections?: readonly string[];
  analytics?: AiGenerationContext;
  model?: string;
  quality?: ImageGenerationQuality;
  /** Evals turn fallbacks off so each picture comes from the model under test. */
  useFallback?: boolean;
};

export async function generateMindMapImage({
  analytics,
  corrections,
  language,
  model = defaultModel,
  quality = DEFAULT_QUALITY,
  structure,
  useFallback = true,
}: MindMapImageParams): Promise<{
  data: { image: Uint8Array; mediaType: string };
  prompt: string;
  provenance: TaskProvenance;
}> {
  const content = formatMindMapImageContent({ corrections, language, structure });

  const { provenance, result } = await runImageTaskGeneration({
    analytics,
    generate: ({ promptTraining }) =>
      generateImageWithSafetyRetry({
        analytics,
        buildPrompt: ({ input }) => buildMindMapImagePrompt(input),
        input: content,
        maxImagesPerCall: 1,
        model,
        providerOptions: buildImageProviderOptions({
          model,
          promptTraining,
          quality,
          size: IMAGE_SIZE,
          useFallback,
        }),
        size: IMAGE_SIZE,
      }),
    libraryInput: true,
    promptVersion: `mind-map-style-v${MIND_MAP_STYLE_VERSION}`,
    requestedModel: model,
    systemPrompt: MIND_MAP_IMAGE_TEMPLATE,
    task: "mind-map-image",
  });

  return {
    data: { image: result.image.uint8Array, mediaType: result.image.mediaType },
    prompt: buildMindMapImagePrompt(content),
    provenance,
  };
}
