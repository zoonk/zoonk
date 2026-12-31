import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { generateImage } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { readFailedAttempts } from "../../provenance/gateway-metadata";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { saysImageRefused } from "../_utils/generate-image-with-safety-retry";
import { runImageChain } from "../_utils/run-image-chain";
import { type IconNeed } from "./icon-need";
import stylePrompt from "./lesson-icon-style.prompt.md";

/**
 * The model lesson pictures use: it drew as well as GPT Image 2.6 on the feasibility study's
 * subjects for a fraction of the price.
 */
const defaultModel = "openai/gpt-image-2.5-flare";

/**
 * Another maker's, never OpenAI's other model: OpenAI refuses a subject for all its models, and a
 * lesson waits while each one is asked.
 */
const fallbackModels = ["microsoft/mai-image-2.7-flash"] as const;

const DEFAULT_QUALITY: ImageGenerationQuality = "low";
const ICON_SIZE = "1024x1024";

/** Bump it when the style changes, so icons drawn before can be found and redrawn. */
export const LESSON_ICON_STYLE_VERSION = 3;

export type LessonIconImageParams = {
  need: IconNeed;
  analytics?: AiGenerationContext;
  model?: string;
  quality?: ImageGenerationQuality;
  /** Evals turn fallbacks off so each icon comes from the model under test. */
  useFallback?: boolean;
};

/** One that was only down may still draw what the others refuse. */
function isRefusedByEveryModel(error: Error): boolean {
  const models = readFailedAttempts(error);

  return (
    models.length > 0 &&
    models.every((answers) => answers.some((answer) => saysImageRefused(answer)))
  );
}

/**
 * One image call, so its workflow step pays for one drawing per try. Null when every model refuses the
 * subject, which asking again doesn't change. It's never rewritten into one they'd draw, as other
 * pictures are: every lesson that asks for the name would show something else. The prompt keeps the
 * no-training filter: the icon's name may come from a private lesson.
 */
export async function generateLessonIconImage({
  analytics,
  model = defaultModel,
  need,
  quality = DEFAULT_QUALITY,
  useFallback = true,
}: LessonIconImageParams) {
  const meaning = need.searchWords.length > 0 ? ` (${need.searchWords.join(", ")})` : "";
  const prompt = stylePrompt.replace("{{SUBJECT}}", () => `${need.name}${meaning}`);

  const { data, error } = await safeAsync(() =>
    runImageTaskGeneration({
      analytics,
      generate: ({ promptTraining }) =>
        runImageChain({
          background: "transparent",
          draw: (call) => generateImage({ ...call, maxImagesPerCall: 1, prompt, size: ICON_SIZE }),
          fallbackModels,
          model,
          promptTraining,
          quality,
          size: ICON_SIZE,
          useFallback,
        }),
      promptVersion: `icon-style-v${LESSON_ICON_STYLE_VERSION}`,
      requestedModel: model,
      systemPrompt: stylePrompt,
      task: "lesson-icon",
    }),
  );

  if (error && isRefusedByEveryModel(error)) {
    logWarning("The image models refused a lesson icon");
    return null;
  }

  if (error) {
    throw error;
  }

  return { data: { image: data.result.image }, prompt, provenance: data.provenance };
}
