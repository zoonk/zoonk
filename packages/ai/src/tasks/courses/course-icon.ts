import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { drawPicture } from "../_utils/draw-picture";
import { getPromptLanguageName } from "../_utils/prompt-language";
import promptTemplate from "./course-icon.prompt.md";

/** Chosen on the course-icon eval. */
const defaultModel = "openai/gpt-image-2.5-flare";
const DEFAULT_QUALITY: ImageGenerationQuality = "low";
const ICON_SIZE = "1024x1024";

function buildCourseIconPrompt(input: string): string {
  return promptTemplate.replace("{{INPUT}}", () => input);
}

/** The only caller-owned part of the prompt, so a safety retry rewrites just this. */
function formatCourseIconInput({
  description,
  language,
  title,
}: Pick<CourseIconParams, "description" | "language" | "title">): string {
  return [
    `LANGUAGE: ${getPromptLanguageName({ language })}`,
    `TOPIC: ${title}`,
    description ? `CONTEXT: ${description}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export type CourseIconParams = {
  title: string;
  /** The title's language: "Physique" is physics in French and a body in English. */
  language: string;
  /** The course's description, so a broad title like "Energy" gets the right object. */
  description?: string | null;
  analytics?: AiGenerationContext;
  model?: string;
  quality?: ImageGenerationQuality;
  /** Evals turn fallbacks off so each icon comes from the model under test. */
  useFallback?: boolean;
};

export async function generateCourseIcon({
  analytics,
  description,
  language,
  model = defaultModel,
  quality = DEFAULT_QUALITY,
  title,
  useFallback = true,
}: CourseIconParams) {
  const input = formatCourseIconInput({ description, language, title });

  const { provenance, result } = await runImageTaskGeneration({
    analytics,
    generate: () =>
      drawPicture({
        analytics,
        buildPrompt: buildCourseIconPrompt,
        input,
        model,
        quality,
        size: ICON_SIZE,
        useFallback,
      }),
    requestedModel: model,
    systemPrompt: promptTemplate,
    task: "course-icon",
  });

  return { data: { image: result.image }, prompt: buildCourseIconPrompt(input), provenance };
}
