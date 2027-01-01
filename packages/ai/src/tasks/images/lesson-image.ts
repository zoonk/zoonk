import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { drawPicture } from "../_utils/draw-picture";
import { type ImageScene } from "./image-scene-schema";
import {
  IMAGE_SIZES,
  IMAGE_STYLE_VERSION,
  type ImageCanvas,
  type ImagePalette,
} from "./image-style";
import {
  LESSON_IMAGE_TEMPLATE,
  buildLessonImagePrompt,
  formatImageSceneInput,
} from "./lesson-image-prompt";

/**
 * Low quality is enough for flat scenes, and medium costs several times more. It beat gpt-image-2
 * on the lesson-image eval. Muse Image 2.0 draws faster at the same price, but blind readers
 * preferred Flare (comparison `lesson-image/muse-image-2-0`).
 */
const defaultModel = "openai/gpt-image-2.5-flare";
const DEFAULT_QUALITY: ImageGenerationQuality = "low";

export type LessonImageParams = {
  scene: ImageScene;
  canvas?: ImageCanvas;
  corrections?: readonly string[];
  language: string;
  palette: ImagePalette;
  analytics?: AiGenerationContext;
  model?: string;
  quality?: ImageGenerationQuality;
  /** Evals turn fallbacks off so each image comes from the model under test. */
  useFallback?: boolean;
};

/**
 * The prompt version names the style version, so images can be grouped by the rules that drew them.
 */
export async function generateLessonImage({
  analytics,
  canvas = "landscape",
  corrections,
  language,
  model = defaultModel,
  palette,
  quality = DEFAULT_QUALITY,
  scene,
  useFallback = true,
}: LessonImageParams) {
  const sceneInput = formatImageSceneInput({ corrections, language, scene });
  const size = IMAGE_SIZES[canvas];

  const { provenance, result } = await runImageTaskGeneration({
    analytics,
    generate: () =>
      drawPicture({
        analytics,
        buildPrompt: (input) => buildLessonImagePrompt({ canvas, palette, sceneInput: input }),
        input: sceneInput,
        model,
        quality,
        size,
        useFallback,
      }),
    promptVersion: `style-v${IMAGE_STYLE_VERSION}`,
    requestedModel: model,
    systemPrompt: LESSON_IMAGE_TEMPLATE,
    task: "lesson-image",
  });

  const prompt = buildLessonImagePrompt({ canvas, palette, sceneInput });

  return { data: { image: result.image }, prompt, provenance };
}
