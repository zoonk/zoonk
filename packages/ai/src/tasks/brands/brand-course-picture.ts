import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { drawPicture } from "../_utils/draw-picture";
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

  const buildPrompt = (input: string) => template.replace("{{SUBJECT}}", () => input);

  const { provenance, result } = await runImageTaskGeneration({
    analytics,
    generate: () =>
      drawPicture({
        analytics,
        buildPrompt,
        input: subject,
        model,
        quality,
        size: SIZE,
        useFallback,
      }),
    requestedModel: model,
    systemPrompt: promptTemplate,
    task: "brand-course-picture",
  });

  return { data: { image: result.image }, prompt: buildPrompt(subject), provenance };
}
