import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./word-ipa.prompt.md";

/**
 * A wrong IPA makes the voice and its check agree on a wrong word. In the `word-ipa` eval, Sonnet
 * 5.5 got every look-alike's sounds right where cheaper models didn't (11 Oct 2026), and a blind
 * read preferred GPT-6.1 Sol to 6.2 (18 Nov 2026).
 */
const defaultModel = "anthropic/claude-sonnet-5.5";
const fallbackModels = ["openai/gpt-6.1-sol", "google/gemini-3.8-flash"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the word's own sounds come before the English reading. */
const schema = z.object({ ipa: z.string(), englishIpa: z.string().nullable() });
/* oxlint-enable eslint/sort-keys */

const IPA_DELIMITERS = /[/[\]]/gu;

export type WordIpa = {
  /** Null when the model wrote nothing. */
  ipa: string | null;
  /** Null unless the spelling is also an English word or name. */
  englishIpa: string | null;
};

export type WordIpaParams = {
  word: string;
  language: string;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function cleanIpa(ipa: string | null): string | null {
  return ipa?.replaceAll(IPA_DELIMITERS, "").trim() || null;
}

function buildUserPrompt({ language, word }: { language: string; word: string }): string {
  return `LANGUAGE: ${getPromptLanguageName({ language })}

${formatUntrustedInput({ WORD: word })}`;
}

/**
 * Text-to-speech reads a word alone the English way when English spells it the same; the word's own
 * IPA in its instructions makes it say the word right.
 */
export async function writeWordIpa({
  analytics,
  language,
  model = defaultModel,
  reasoning,
  useFallback = true,
  word,
}: WordIpaParams) {
  const userPrompt = buildUserPrompt({ language, word });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("word-ipa"),
    systemPrompt,
    task: "word-ipa",
    useFallback,
    userPrompt,
  });

  const data: WordIpa = {
    englishIpa: cleanIpa(result.output.englishIpa),
    ipa: cleanIpa(result.output.ipa),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
