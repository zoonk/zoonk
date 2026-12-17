import "server-only";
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
 * The mind-map-check eval (16 Dec 2026, 19 drawings with 50 known misspelled, extra or missing words
 * × 2 runs, at no reasoning): Gemini 4 Hydrogen reported 92 of 100 errors, flagged no right word and
 * made production's call (keep, redraw or drop) rightly on 36 of 38 reads, at $9.85 per 1k and a p50
 * of 6 seconds. Its two wrong calls read "Kazdą" as "Każdą", which no model caught. Gemini 3.8
 * Flash, the reader before it, reported 73, flagged 8 right words and made 28 right calls at $1.16;
 * on the seven Polish and Turkish drawings, whose mistakes are marks on letters, it reported 11 of
 * 26 where Hydrogen reported 22, and it let a drawing with four wrong words pass. GPT-6.1 Terra
 * reported 61 of 100, Haiku 5.5 56, Luna 23, and Gemini 3.5 Flash Lite 77 with 20 right words flagged.
 */
const defaultModel = "google/gemini-4-hydrogen";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["google/gemini-3.8-flash", "openai/gpt-6.1-terra"] as const;

const schema = z.object({ lines: z.array(z.string()) });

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
  model = defaultModel,
  reasoning = defaultReasoning,
  structure,
  useFallback = true,
  wait = "later",
}: MindMapCheckParams) {
  const providerOptions = buildProviderOptions({
    fallbackModels,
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
