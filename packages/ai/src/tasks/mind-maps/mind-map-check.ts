import "server-only";
import { type SupportedLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import {
  type CallWait,
  type Reasoning,
  buildProviderOptions,
  chooseServiceTier,
} from "../../provider-options";
import systemPrompt from "./mind-map-check.prompt.md";
import { type MindMapStructure, listMindMapTexts } from "./mind-map-schema";
import { compareMindMapText } from "./mind-map-text";

/**
 * In the `mind-map-check` eval (17 Dec 2026), Gemini 3.8 Flash made the right call on 28 of 30 English,
 * Portuguese and Spanish reads and flagged no right word, at an eighth of Hydrogen's price. It misreads
 * letters that carry marks or aren't Latin, so `MARK_READER_LOCALES` go to Helium, which matched
 * Hydrogen there (21 Dec 2026).
 */
const defaultModel = "google/gemini-3.8-flash";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;

const MARK_READER_MODEL = "google/gemini-helium";
const MARK_READER_FALLBACKS = ["google/gemini-3.8-flash", "openai/gpt-6.1-terra"] as const;
const MARK_READER_LOCALES: ReadonlySet<SupportedLocale> = new Set(["ja", "ko", "pl", "tr"]);

function chooseReader({ language, model }: { language: string; model?: string }) {
  if (model) {
    return { fallbackModels, model };
  }

  return MARK_READER_LOCALES.has(getSupportedLocaleFromLanguage(language))
    ? { fallbackModels: MARK_READER_FALLBACKS, model: MARK_READER_MODEL }
    : { fallbackModels, model: defaultModel };
}

/**
 * Gemini 3.8 Flash now and then writes a control character for an accented letter ("Id\u0000e" for
 * "Idée"; 2 of about 40 reads of French, Spanish, Portuguese, German and Italian maps, 17 Dec 2026),
 * which would fail a right picture, so such a reading throws and its step reads the picture again.
 */
const CONTROL_CHARACTER = /[^\P{Cc}\t\n\r]/u;

const schema = z.object({
  lines: z.array(
    z.string().refine((line) => !CONTROL_CHARACTER.test(line), "A line has a control character."),
  ),
});

/** A list of problems short enough for a model to read as corrections. */
const MAX_LISTED_WORDS = 12;

type MindMapCheckVerdict = {
  missing: string[];
  passed: boolean;
  /** Quoting the words, for the next drawing's corrections. */
  problems: string[];
  transcript: string[];
  /** Misspelled, garbled or extra. */
  unknown: string[];
};

export type MindMapCheckParams = {
  image: { data: Uint8Array; mediaType: string };
  structure: MindMapStructure;
  language: string;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  /** `soon` when someone waits for the check to see the picture. */
  wait?: Extract<CallWait, "later" | "soon">;
};

function quote(words: readonly string[]): string {
  return words
    .slice(0, MAX_LISTED_WORDS)
    .map((word) => `'${word}'`)
    .join(", ");
}

function describeProblems({
  missing,
  unknown,
}: {
  missing: readonly string[];
  unknown: readonly string[];
}): string[] {
  return [
    unknown.length > 0 &&
      `words that aren't in the map's text (misspelled, garbled or extra): ${quote(unknown)}`,
    missing.length > 0 && `words of the map's text the picture leaves out: ${quote(missing)}`,
  ].filter((problem) => typeof problem === "string");
}

/**
 * A vision model reads every word as written and code compares them with the map's text. It fails
 * only on a serious problem (several wrong words, or a part left out); `problems` lists every
 * difference, a passing picture's too.
 */
export async function checkMindMapImage({
  analytics,
  image,
  language,
  model: requestedModel,
  reasoning = defaultReasoning,
  structure,
  useFallback = true,
  wait = "later",
}: MindMapCheckParams) {
  const { fallbackModels: chain, model } = chooseReader({ language, model: requestedModel });

  const providerOptions = buildProviderOptions({
    fallbackModels: chain,
    model,
    serviceTier: chooseServiceTier({ wait }),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        messages: [
          {
            content: [{ data: image.data, mediaType: image.mediaType, type: "file" }],
            role: "user",
          },
        ],
        model,
        output: Output.object({ schema }),
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "mind-map-check",
  });

  const transcript = result.output.lines;

  const comparison = compareMindMapText({
    expected: listMindMapTexts({ language, structure }),
    language,
    transcript,
  });

  const data: MindMapCheckVerdict = {
    missing: comparison.missing,
    passed: comparison.passed,
    problems: describeProblems(comparison),
    transcript,
    unknown: comparison.unknown,
  };

  return { data, provenance };
}
