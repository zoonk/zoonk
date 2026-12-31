import "server-only";
import { logWarning } from "@zoonk/utils/logger";
import { getModelFamily } from "../../_utils/model-family";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { ImageRefusedError, runImageChain } from "../_utils/draw-picture";
import { type IconNeed } from "./icon-need";
import stylePrompt from "./lesson-icon-style.prompt.md";

/**
 * The model lesson pictures use: it drew as well as GPT Image 2.6 on the feasibility study's
 * subjects for a fraction of the price.
 */
const defaultModel = "openai/gpt-image-2.5-flare";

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

/** The other makers draw the gray checks of an editor when they're asked for a transparent one. */
const BACKGROUNDS = { others: "plain white, with no pattern", transparent: "fully transparent" };

/**
 * One drawing a try, so its workflow step pays for one. Null when every model refuses the subject,
 * which asking again doesn't change. It's never rewritten into one they'd draw, as other pictures
 * are: every lesson that asks for the name would show something else.
 */
export async function generateLessonIconImage({
  analytics,
  model = defaultModel,
  need,
  quality = DEFAULT_QUALITY,
  useFallback = true,
}: LessonIconImageParams) {
  const meaning = need.searchWords.length > 0 ? ` (${need.searchWords.join(", ")})` : "";
  const subject = `${need.name}${meaning}`;

  const buildPrompt = (drawnBy: string) =>
    stylePrompt
      .replace(
        "{{BACKGROUND}}",
        getModelFamily(drawnBy) === "openai" ? BACKGROUNDS.transparent : BACKGROUNDS.others,
      )
      .replace("{{SUBJECT}}", () => subject);

  try {
    const { provenance, result } = await runImageTaskGeneration({
      analytics,
      generate: () =>
        runImageChain({
          background: "transparent",
          model,
          prompt: (call) => buildPrompt(call.model),
          quality,
          size: ICON_SIZE,
          useFallback,
        }),
      promptVersion: `icon-style-v${LESSON_ICON_STYLE_VERSION}`,
      requestedModel: model,
      systemPrompt: stylePrompt,
      task: "lesson-icon",
    });

    return { data: { image: result.image }, prompt: buildPrompt(provenance.model), provenance };
  } catch (error) {
    if (!(error instanceof ImageRefusedError)) {
      throw error;
    }

    logWarning("Every image model refused a lesson icon");
    return null;
  }
}
