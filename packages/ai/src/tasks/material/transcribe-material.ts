import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { toMaterialTranscript } from "./material-transcript";
import systemPrompt from "./transcribe-material.prompt.md";

/**
 * In the transcribe-material eval, Haiku 5.5 and Luna passed every sign, relation and invention
 * check; Haiku read dense cursive better, for less. Gemini 3.8 Flash was as accurate but slow and
 * far dearer, so it only backs up both; Flash Lite kept struck-out words and changed decimals.
 * Haiku's `missingWriting` was right on every run.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["openai/gpt-6-luna", "google/gemini-3.8-flash"] as const;

const USER_PROMPT = "Write down this page.";

// oxlint-disable-next-line eslint/sort-keys -- The model writes the page before it judges what it wrote.
const schema = z.object({ text: z.string(), readable: z.boolean(), missingWriting: z.boolean() });

/** `missingWriting`: the page has sentences, numbers or headings that nobody could read. */
export type MaterialTranscription = { missingWriting: boolean; text: string };

export type TranscribeMaterialParams = {
  /**
   * One photo or one PDF page as an image; a string is base64. Claude refuses images over 5 MB, so
   * callers send it scaled down, about 2000 px on its long side, which also keeps the cost per page.
   */
  image: { data: Uint8Array | string; mediaType: string };
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
};

/** A learner's own file: never `libraryInput`, so it reaches only providers that don't train on prompts. */
export async function transcribeMaterial({
  analytics,
  image,
  model = defaultModel,
  reasoning,
  useFallback = true,
}: TranscribeMaterialParams) {
  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    file: image,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("transcribe-material"),
    systemPrompt,
    task: "transcribe-material",
    useFallback,
    userPrompt: USER_PROMPT,
  });

  return {
    data: {
      missingWriting: result.output.missingWriting,
      text: toMaterialTranscript(result.output),
    } satisfies MaterialTranscription,
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt: USER_PROMPT,
  };
}
