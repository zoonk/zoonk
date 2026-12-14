import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import basePrompt from "./check-clip-reading.prompt.md";
import { type WordReading, describeReading } from "./language-audio-prompt";

/**
 * On 50 labeled clips, three runs each (4 Dec 2026), Gemini 3.8 Flash passed all 90 good runs and
 * caught 53 of 60 misreads (every other word and translation; it missed a Mandarin tone, "Recule"
 * and "Sim" read "Cem"), at $1.24/1k. Two catches took over 20 s, where the audit's step retries. Gemini 3.5 Flash Lite caught 31 ($0.18/1k). MiMo V2.6 Pro, the
 * other provider, caught 52 but flagged 21 good runs, so it's only an outage route.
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
  reading?: WordReading;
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
  reading,
  reasoning,
  serviceTier,
  text,
  useFallback = true,
}: CheckClipReadingParams) {
  const systemPrompt = reading
    ? `${basePrompt}\n\nJudge this specific use. First transcribe the actual vowels, primary stress and tones in IPA without correcting them. Compare with READING. Another valid reading of the spelling, including a different stress pattern, is otherSounds even if a dictionary accepts both. If you cannot distinguish them, choose otherSounds. The respelling approximates native sounds for the reader.`
    : basePrompt;

  const userPrompt = `LANGUAGE: ${getPromptLanguageName({ language })}

${formatUntrustedInput({ TEXT: text, ...(reading ? { READING: describeReading(reading) } : {}) })}`;

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        abortSignal,
        instructions: systemPrompt,
        messages: [
          {
            content: [
              { text: userPrompt, type: "text" },
              { data: audio, mediaType, type: "file" },
            ],
            role: "user",
          },
        ],
        model,
        output: Output.object({ schema }),
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "check-clip-reading",
  });

  const data: ClipReadingCheck = {
    heard: result.output.heard.trim(),
    reading: result.output.reading,
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
