import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./check-clip-reading.prompt.md";

/**
 * In its eval, Gemini 3.8 Flash passed every good clip and caught most misreads. A slow catch times
 * out and the audit's step retries. Gemini 3.5 Flash Lite missed far more misreads, and MiMo V2.6
 * Pro, the other provider, flagged good clips, so it's only an outage route.
 */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["xiaomi/mimo-v2.6-pro"] as const;

const schema = z.object({
  heard: z.string(),
  reading: z.enum(["right", "otherWords", "otherSounds"]),
});

export type ClipReadingCheck = z.infer<typeof schema>;

type CheckClipReadingParams = {
  audio: Uint8Array;
  mediaType: string;
  language: string;
  text: string;
  analytics?: AiGenerationContext;
  abortSignal?: AbortSignal;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

/**
 * Hears whether a clip says its text as a native speaker would. Stricter than a learner's
 * pronunciation check, where an accent that's understood passes, since learners copy the clip.
 */
export async function checkClipReading({
  abortSignal,
  analytics,
  audio,
  language,
  mediaType,
  model = defaultModel,
  reasoning,
  serviceTier,
  text,
  useFallback = true,
}: CheckClipReadingParams) {
  const userPrompt = `LANGUAGE: ${getPromptLanguageName({ language })}

${formatUntrustedInput({ TEXT: text })}`;

  const { provenance, result } = await runObjectTask({
    abortSignal,
    analytics,
    fallbackModels,
    file: { data: audio, mediaType },
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "check-clip-reading",
    useFallback,
    userPrompt,
  });

  const data: ClipReadingCheck = {
    heard: result.output.heard.trim(),
    reading: result.output.reading,
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
