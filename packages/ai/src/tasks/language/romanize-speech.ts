import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import taskPrompt from "./romanize-speech.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ sound: z.string() });

export type RomanizeSpeechParams = {
  heard: string;
  language: string;
  line: string;
  lineSound: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** A transcriber writes Japanese in kanji whatever it's asked, so only a reader can tell its sound. */
export async function romanizeSpeech({
  analytics,
  heard,
  language,
  line,
  lineSound,
  model = defaultModel,
  reasoning = "none",
  useFallback = true,
}: RomanizeSpeechParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: language,
    template: taskPrompt,
  });

  const userPrompt = `
    LINE: ${line}
    LINE_SOUND: ${lineSound}

${formatUntrustedInput({ HEARD: heard })}
  `;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("romanize-speech"),
    systemPrompt,
    task: "romanize-speech",
    useFallback,
    userPrompt,
  });

  return {
    data: { sound: result.output.sound.trim() },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
