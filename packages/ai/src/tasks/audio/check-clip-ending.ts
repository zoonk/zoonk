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
 * down on 7 May 2027. `findClipAddition` stops waiting after 5 s, so a model counts only what it
 * catches by then: in the last round, MiMo V2.6 Pro caught 22 of 33 ($0.16), Gemini 3.5 Flash Lite
 * 13 (it always answers in time), Gemini 4 Neon 11 ($5.92), Gemini 3.8 Flash 4 to 7 at any
 * reasoning level ($0.64), and MiMo V2.6 Flash 11 of 66 (30 with reasoning off) on 3 Dec 2026.
 */
const defaultModel = "google/gemini-3.1-flash-lite";
const fallbackModels = ["xiaomi/mimo-v2.6-pro", "google/gemini-3.5-flash-lite"] as const;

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
