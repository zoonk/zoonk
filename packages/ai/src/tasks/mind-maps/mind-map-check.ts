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
 * The mind-map-check eval (17 Dec 2026, 35 drawings in all ten languages × 2 runs, at no reasoning).
 * On the English, Portuguese and Spanish drawings Gemini 3.8 Flash made production's call (keep,
 * redraw or drop) rightly on 28 of 30 reads and reported 50 of 58 wrong words with none flagged
 * wrongly, at $1.20 per 1k on flex; Gemini 4 Hydrogen got 30 and 54 at $9.77, since it reasons even
 * at none and has no flex tier. Both read the French, German and Italian maps clean, as they are.
 * Where letters carry marks or the script isn't Latin, Flash falls behind: on the Polish and Turkish
 * drawings it reported 11 of 26 wrong words and flagged 10 right ones where Hydrogen reported 22 and
 * flagged none, and on the Korean map it missed "원저" for "원자". GPT-6.1 Terra reported 40 of the
 * 58, Gemini Decision 2 46 with 4 right words flagged, and Gemini 3.5 Flash Lite writes accented
 * letters as HTML entities ("aacute"), flagging 27 right words. On the Japanese, Korean, Polish and
 * Turkish drawings (21 Dec 2026, 2 runs), Gemini Helium made the same calls as Hydrogen on every
 * read, missed one more of the wrong words and flagged one right word on a map it failed anyway, at
 * $5.14 per 1k against $9.43 over all 35 drawings and 3.2 s p50 against 6.4 s.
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
const LINE_SPACING: ReadonlySet<string> = new Set(["\t", "\n", "\r"]);
const FIRST_PRINTABLE_CODE = 32;
const DELETE_CODE = 127;

function hasControlCharacter(line: string): boolean {
  for (let index = 0; index < line.length; index += 1) {
    const code = line.codePointAt(index) ?? 0;

    if (
      (code < FIRST_PRINTABLE_CODE && !LINE_SPACING.has(line.charAt(index))) ||
      code === DELETE_CODE
    ) {
      return true;
    }
  }

  return false;
}

const schema = z.object({
  lines: z.array(
    z.string().refine((line) => !hasControlCharacter(line), "A line has a control character."),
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
  /**
   * `soon` when someone waits for the check to see the picture. Hydrogen was no faster on the
   * priority tier (a p50 of 6.9 seconds against 6.2, at $0.019 against $0.010 a check, 16 Dec 2026).
   */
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
