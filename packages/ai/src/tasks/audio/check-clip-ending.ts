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
 * Nobody waits on this check, so the most accurate model wins and cost breaks the tie. On 35 labeled
 * clips, three runs each (5 Dec 2026), MiMo V2.6 Flash, Gemini 3.8 Flash and Gemini 3.6 Flash caught
 * all 33 additions with no false alarm, at $0.03, $0.64 and $0.84 per 1k. Gemini 4 Hydrogen missed 2,
 * MiMo V2.6 Pro called one clean clip added, Gemini 3.1 Flash Lite (gone 7 May 2027) missed 2
 * with 3 false alarms, and Muse Spark Open caught 2 of 33. Gemini Omni 1.2 Flash refuses audio
 * through the gateway. MiMo takes no JSON schema, so it writes the answer from the prompt; none of
 * its 105 broke the schema.
 */
const defaultModel = "xiaomi/mimo-v2.6-flash";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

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
