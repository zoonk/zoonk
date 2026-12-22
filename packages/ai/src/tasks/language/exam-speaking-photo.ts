import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { generateImageWithSafetyRetry } from "../_utils/generate-image-with-safety-retry";
import { runImageChain } from "../_utils/run-image-chain";

/** Low quality is enough: a speaking task's photo only needs a clear everyday scene. */
const defaultModel = "openai/gpt-image-2.5-flare";
const DEFAULT_QUALITY: ImageGenerationQuality = "low";

/** Landscape, like the photos printed on an exam's task sheet. */
const PHOTO_SIZE = "1536x1024";

/** Changes to the template below that the scene doesn't show. */
const PHOTO_PROMPT_VERSION = "exam-photo-v1";

const PHOTO_TEMPLATE =
  "A realistic documentary-style photograph with natural light and natural colors, of this everyday moment: {{SCENE}}. Real people with natural expressions, nobody famous. Nothing to read anywhere in the picture: no text, letters, numbers, signs, labels, logos or watermarks.";

export type DrawExamSpeakingPhotoParams = {
  /** In English. */
  scene: string;
  analytics?: AiGenerationContext;
  model?: string;
  quality?: ImageGenerationQuality;
  useFallback?: boolean;
};

function buildPrompt({ input }: { input: string }): string {
  return PHOTO_TEMPLATE.replace("{{SCENE}}", () => input.trim().replace(/\.+$/u, ""));
}

/** The picture holds nothing about the learner. */
export async function drawExamSpeakingPhoto({
  analytics,
  model = defaultModel,
  quality = DEFAULT_QUALITY,
  scene,
  useFallback = true,
}: DrawExamSpeakingPhotoParams) {
  const { provenance, result } = await runImageTaskGeneration({
    analytics,
    generate: ({ promptTraining }) =>
      runImageChain({
        draw: (call) =>
          generateImageWithSafetyRetry({
            ...call,
            analytics,
            buildPrompt,
            input: scene,
            maxImagesPerCall: 1,
            size: PHOTO_SIZE,
          }),
        model,
        promptTraining,
        quality,
        size: PHOTO_SIZE,
        useFallback,
      }),
    promptVersion: PHOTO_PROMPT_VERSION,
    requestedModel: model,
    systemPrompt: PHOTO_TEMPLATE,
    task: "exam-speaking-photo",
  });

  return { data: { image: result.image }, provenance };
}
