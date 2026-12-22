import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type TaskProvenance } from "../../provenance/task-provenance";
import { type ImageGenerationQuality } from "../../provider-options";
import { generateImageWithSafetyRetry } from "../_utils/generate-image-with-safety-retry";
import { runImageChain } from "../_utils/run-image-chain";
import {
  MIND_MAP_IMAGE_TEMPLATE,
  MIND_MAP_STYLE_VERSION,
  buildMindMapImagePrompt,
  formatMindMapImageContent,
} from "./mind-map-image-prompt";
import { type MindMapStructure } from "./mind-map-schema";

/**
 * Flare and Muse Image 2.0 tie: blind readers split 7 to 10 with 9 ties and the owner found them
 * about the same (comparisons `mind-map-image/muse-image-2-0` and `muse-image-2-0-second-read`, 22
 * Dec 2026). Both cost $0.01 a map. Muse drew in 5.4 s to Flare's 12 s and misspelled a word on 0 of
 * 24 maps to Flare's 3 of 27. The owner kept Flare to use our OpenAI credits, with Muse behind it.
 */
const defaultModel = "openai/gpt-image-2.5-flare";

const fallbackModels = ["meta/muse-image-2.0", "microsoft/mai-image-2.7-flash"] as const;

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
      runImageChain({
        draw: (call) =>
          generateImageWithSafetyRetry({
            ...call,
            analytics,
            buildPrompt: ({ input }) => buildMindMapImagePrompt(input),
            input: content,
            maxImagesPerCall: 1,
            size: IMAGE_SIZE,
          }),
        fallbackModels,
        model,
        promptTraining,
        quality,
        size: IMAGE_SIZE,
        useFallback,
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
