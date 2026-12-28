import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import { type WordReading } from "./language-audio-prompt";
import systemPrompt from "./match-clip-reading.prompt.md";

/**
 * In the `match-clip-reading` eval (26 Dec 2026), Luna and Haiku 5.5 never passed a wrong reading,
 * and Luna costs less. Gemini 3.5 Flash Lite passed two wrong Mandarin tones and syllables.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ matches: z.boolean() });

export type ClipReadingMatch = z.infer<typeof schema>;

/**
 * Whether what a listener heard is the reading a word needs. Kept apart from the listening
 * (`checkClipReading`), because a listener told which stress to expect often reports the other one.
 */
export async function matchClipReading({
  abortSignal,
  analytics,
  heard,
  language,
  model = defaultModel,
  reading,
  reasoning,
  serviceTier,
  text,
  useFallback = true,
}: {
  abortSignal?: AbortSignal;
  analytics?: AiGenerationContext;
  heard: string;
  language: string;
  model?: string;
  reading: WordReading;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  text: string;
  useFallback?: boolean;
}) {
  const wanted = [
    reading.ipa && `/${reading.ipa}/`,
    reading.romanization && `romanized ${reading.romanization}`,
  ]
    .filter(Boolean)
    .join(", ");

  const userPrompt = `LANGUAGE: ${getPromptLanguageName({ language })}

${formatUntrustedInput({ HEARD: heard, TEXT: text, WANTED: wanted })}`;

  const { provenance, result } = await runObjectTask({
    abortSignal,
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "match-clip-reading",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
