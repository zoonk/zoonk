import "server-only";
import { getLanguageName } from "@zoonk/utils/languages";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { type LessonThing } from "../_utils/lesson-curriculum";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { type ContentStage, fillStageRules } from "../_utils/stage";
import { type ImageScene, imageSceneAnswerSchema, normalizeImageScene } from "./image-scene-schema";
import promptTemplate from "./image-scene.prompt.md";

/**
 * The scene decides whether the picture teaches, and costs little next to the image itself. In its
 * eval, Muse Ember scored as well as Gemini 3.8 Flash, sooner and for less, and a blind read split
 * them evenly. Ember 1.1 ties 1.0, faster and cheaper.
 */
const defaultModel = "meta/muse-ember-1.1";
const fallbackModels = ["google/gemini-3.8-flash", "openai/gpt-6-luna"] as const;

export type ImageSceneInput = {
  language: string;
  /** The age of the people a lesson for that age draws. */
  stage?: ContentStage | null;
  /** False for language courses. */
  textAllowed: boolean;
  /** What the lesson's pictures share, each with its one look. A board is drawn from them. */
  things?: readonly LessonThing[];
  request: string;
  alt?: string | null;
  screenText?: string | null;
  context?: string | null;
  /** What the picture check found wrong in the last picture drawn for this request. */
  findings?: readonly string[] | null;
};

export type ImageSceneParams = ImageSceneInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function buildUserPrompt(input: ImageSceneInput): string {
  const lines = [
    input.textAllowed &&
      `LANGUAGE: ${getLanguageName({ targetLanguage: input.language, userLanguage: "en" })}`,
    `REQUEST: ${input.request}`,
    `ALT: ${input.alt || "none"}`,
    `SCREEN_TEXT: ${input.screenText || "none"}`,
    `CONTEXT: ${input.context || "none"}`,
    input.things?.length &&
      `THINGS: ${input.things.map(({ look, name }) => `${name} = ${look}`).join("; ")}`,
    `FINDINGS: ${input.findings?.length ? input.findings.join("; ") : "none"}`,
  ];

  return `\n${lines
    .filter(Boolean)
    .map((line) => `    ${line}`)
    .join("\n")}\n  `;
}

/** Code enforces the scene's limits, so the style never depends on the model obeying. */
export async function generateImageScene({
  analytics,
  model = defaultModel,
  reasoning,
  useFallback = true,
  ...input
}: ImageSceneParams) {
  const systemPrompt = fillStageRules({
    stage: input.stage,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: {
        stage: Boolean(input.stage),
        text: input.textAllowed,
        things: Boolean(input.things?.length),
      },
    }),
  });

  const userPrompt = buildUserPrompt(input);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: imageSceneAnswerSchema({
      hasThings: Boolean(input.things?.length),
      textAllowed: input.textAllowed,
    }),
    serviceTier: taskServiceTier("image-scene"),
    systemPrompt,
    task: "image-scene",
    useFallback,
    userPrompt,
  });

  const data: ImageScene = normalizeImageScene(result.output, input.things);

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
