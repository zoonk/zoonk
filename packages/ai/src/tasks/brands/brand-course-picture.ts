import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { generateImageWithSafetyRetry } from "../_utils/generate-image-with-safety-retry";
import { runImageChain } from "../_utils/run-image-chain";
import promptTemplate from "./brand-course-picture.prompt.md";

const defaultModel = "openai/gpt-image-2.5-flare";
const DEFAULT_QUALITY: ImageGenerationQuality = "low";
const SIZE = "1536x1024";

export type BrandCoursePictureParams = {
  /** The backdrop, in words or `#rrggbb`. */
  color: string;
  subject: string;
  analytics?: AiGenerationContext;
  model?: string;
  quality?: ImageGenerationQuality;
  useFallback?: boolean;
};

export async function drawBrandCoursePicture({
  analytics,
  color,
  model = defaultModel,
  quality = DEFAULT_QUALITY,
  subject,
  useFallback = true,
}: BrandCoursePictureParams) {
  const template = promptTemplate.replace("{{COLOR}}", () => color);

  const buildPrompt = ({ input }: { input: string }) =>
    template.replace("{{SUBJECT}}", () => input);

  const { provenance, result } = await runImageTaskGeneration({
    analytics,
    generate: ({ promptTraining }) =>
      runImageChain({
        draw: (call) =>
          generateImageWithSafetyRetry({
            ...call,
            analytics,
            buildPrompt,
            input: subject,
            maxImagesPerCall: 1,
            size: SIZE,
          }),
        model,
        promptTraining,
        quality,
        size: SIZE,
        useFallback,
      }),
    libraryInput: true,
    requestedModel: model,
    systemPrompt: promptTemplate,
    task: "brand-course-picture",
  });

  return { data: { image: result.image }, prompt: buildPrompt({ input: subject }), provenance };
}
