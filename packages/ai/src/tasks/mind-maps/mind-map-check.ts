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
 * The mind-map-check eval (9 Dec 2026, 12 drawings with 34 known misspelled, extra or missing words
 * × 2 runs, at no reasoning): Gemini 3.8 Flash reported 60 of 68 errors, flagged 2 right words and
 * passed or failed every picture rightly, at $1.11 per 1k. GPT-6.1 Terra reported 52, flagged 2 and
 * judged every picture rightly, at $1.43; Haiku 5.5 reported 47, flagged 9 and let one misspelled
 * map pass, at $0.42. Gemini 3.5 Flash Lite reported 60 but raised 3 false alarms on 2 of 8 clean
 * maps' runs, and Luna read most misspellings as the right word (18 of 68). A chapter's check
 * runs after its map is shown and asks for flex, which makes Gemini's p50 about a minute; a map
 * whose picture waits for its check (`wait: "learner"`) asks for priority: on flex a visitor's
 * map took three minutes (10 Dec 2026).
 */
const defaultModel = "google/gemini-3.8-flash";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6.1-terra", "anthropic/claude-haiku-5.5"] as const;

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
  /** Words the stored picture may carry that aren't the map's, such as its brand mark's. */
  allowedWords?: readonly string[];
  useFallback?: boolean;
  /** Whether someone is waiting for the check to see the picture. */
  wait?: Extract<CallWait, "later" | "learner">;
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
 * only on a serious problem (several wrong words, or a part left out).
 */
export async function checkMindMapImage({
  allowedWords,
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
    allowedWords,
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
