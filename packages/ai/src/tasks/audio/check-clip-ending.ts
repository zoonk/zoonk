import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./check-clip-ending.prompt.md";

/**
 * On 35 labeled clips, two rounds of three runs (2 Dec 2026), Gemini 3.1 Flash Lite caught 57 of 66
 * additions and called 6 of 144 clean clips added, at $0.13 per 1k and 1.9 s p95. Google shuts it
 * down on 7 May 2027, but its successor, Gemini 3.5 Flash Lite, caught 9 to 13 of 33 at every
 * reasoning level. Gemini 3.8 Flash caught all with no false alarm at $0.64 but 38 s p95, MiMo V2.6
 * Pro caught 65 of 66 at $0.16 but 30 s p95, and Gemini 4 Neon caught all at $5.92 and 9 s p95:
 * each too long for a learner tapping a new phrase. On 3 Dec 2026, MiMo V2.6 Flash caught all 66
 * and called 1 of 144 clean clips added at $0.03 per 1k, 5.2 s p50 and 36 s p95 (the same with
 * reasoning off), so it backs Flash Lite up first, from another provider.
 */
const defaultModel = "google/gemini-3.1-flash-lite";
const fallbackModels = ["xiaomi/mimo-v2.6-flash", "google/gemini-3.8-flash"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the model writes what it heard before choosing. */
const schema = z.object({ heard: z.string(), added: z.enum(["none", "speech", "sound"]) });
/* oxlint-enable eslint/sort-keys */

export type ClipEndingCheck = z.infer<typeof schema>;

type CheckClipEndingParams = {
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
 * Hears whether a clip says anything before or after its text, as a voice does when it finishes a
 * phrase left open ("vivo in" read as "vivo in ca"). A misread word with nothing added passes.
 */
export async function checkClipEnding({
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
}: CheckClipEndingParams) {
  const userPrompt = `LANGUAGE: ${getPromptLanguageName({ language })}

${formatUntrustedInput({ TEXT: text })}`;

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
    task: "check-clip-ending",
  });

  const data: ClipEndingCheck = { added: result.output.added, heard: result.output.heard.trim() };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
