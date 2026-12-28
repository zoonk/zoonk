import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runImageTaskGeneration } from "../../provenance/run-image-generation";
import { type ImageGenerationQuality } from "../../provider-options";
import { generateImageWithSafetyRetry } from "../_utils/generate-image-with-safety-retry";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runImageChain } from "../_utils/run-image-chain";
import promptTemplate from "./course-icon.prompt.md";

/** It scored 8.27 on the course-icon eval at about $0.007 an icon (27 Sep 2026). */
const defaultModel = "openai/gpt-image-2.5-flare";
const DEFAULT_QUALITY: ImageGenerationQuality = "low";
const ICON_SIZE = "1024x1024";

function buildCourseIconPrompt({ input }: { input: string }): string {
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
    generate: ({ promptTraining }) =>
      runImageChain({
        draw: (call) =>
          generateImageWithSafetyRetry({
            ...call,
            analytics,
            buildPrompt: buildCourseIconPrompt,
            input,
            maxImagesPerCall: 1,
            size: ICON_SIZE,
          }),
        model,
        promptTraining,
        quality,
        size: ICON_SIZE,
        useFallback,
      }),
    libraryInput: true,
    requestedModel: model,
    systemPrompt: promptTemplate,
    task: "course-icon",
  });

  return { data: { image: result.image }, prompt: buildCourseIconPrompt({ input }), provenance };
}
