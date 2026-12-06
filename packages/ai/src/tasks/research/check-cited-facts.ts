import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { pickReviewers } from "../../_utils/model-family";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import systemPrompt from "./check-cited-facts.prompt.md";

/**
 * This gate decides which shared facts are kept: on 74 facts (8 Nov 2026), Flash accepted no
 * unsupported one and rejected 2 supported ones, scoring 9.91 at $13.25/1k. Luna, the other
 * provider, accepted an unsupported fact, so it's only an outage route. Gemini 4 Hydrogen got 213 of
 * 222 fact decisions right to Flash's 217 (18 Nov 2026), at $20.84/1k against $9.71/1k.
 */
const defaultModel = "google/gemini-3.8-flash";
const defaultFallbackModels = ["openai/gpt-6-luna"] as const;

/** Haiku 5.5 checks only facts another provider's model read, when that provider is Google or OpenAI. */
const CHECKERS = [defaultModel, ...defaultFallbackModels, "anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ results: z.array(z.object({ id: z.string(), supported: z.boolean() })) });

export type CitedFact = { id: string; passage: string; statement: string };

export type CheckCitedFactsParams = {
  facts: CitedFact[];
  model?: string;
  fallbackModels?: readonly string[];
  libraryInput?: boolean;
  useFallback?: boolean;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
};

function formatFacts(facts: CitedFact[]): string {
  return JSON.stringify(
    facts.map((fact) => ({ fact: fact.statement, id: fact.id, passage: fact.passage })),
    null,
    2,
  );
}

/**
 * Checkers from providers other than the one whose model read the facts, fallbacks included, since a
 * model tends to miss its own family's mistakes. `readerModel` is the model that actually ran (a
 * provenance's `model`, joined with commas when several did).
 */
export function getCitedFactCheckModels(readerModel: string): {
  fallbackModels: string[];
  model: string;
} {
  return pickReviewers({
    reviewers: CHECKERS,
    writerModels: readerModel.split(",").map((model) => model.trim()),
  });
}

/**
 * Code first checks that the passage is really in the document. A fact the model skipped counts as
 * unsupported.
 */
export async function checkCitedFacts({
  analytics,
  facts,
  fallbackModels = defaultFallbackModels,
  libraryInput = true,
  model = defaultModel,
  reasoning,
  serviceTier,
  useFallback = true,
}: CheckCitedFactsParams) {
  const userPrompt = formatUntrustedInput({ FACTS: formatFacts(facts) });
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput,
    systemPrompt,
    task: "check-cited-facts",
  });

  const supported = new Set(
    result.output.results.filter((item) => item.supported).map((item) => item.id),
  );

  return {
    data: { supportedIds: facts.map((fact) => fact.id).filter((id) => supported.has(id)) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
