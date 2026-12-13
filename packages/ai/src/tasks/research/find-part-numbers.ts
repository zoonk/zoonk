import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import taskPrompt from "./find-part-numbers.prompt.md";
import { type ResearchDocument, toDocumentParts } from "./research-documents";

/**
 * Its own read, since the blueprint reading's schema is at the most states Gemini serves. At low on
 * 3 cases × 2 runs (9 Dec 2026), Flash-Lite and Luna read every part number right, at $3.26/1k and
 * $7.85/1k.
 */
const defaultModel = "google/gemini-3.5-flash-lite";
const fallbackModels = ["openai/gpt-6-luna"] as const;
const defaultReasoning: Reasoning = "low";
const TIMEOUT_MS = 120_000;

/** A subject in one of the parts of the exam that count, both written as the reading wrote them. */
export type PartPair = { part: string; subject: string };

const statedSchema = z
  .object({ document: z.number().int(), label: z.string(), passage: z.string(), value: z.number() })
  .nullable();

const schema = z.object({
  pairs: z.array(
    z.object({ maxPoints: statedSchema, pair: z.number().int(), questions: statedSchema }),
  ),
});

export type PartNumbersFinding = z.infer<typeof schema>["pairs"][number];

function toIntro({
  documents,
  exam,
  pairs,
}: {
  documents: number;
  exam: string;
  pairs: readonly PartPair[];
}): string {
  return [
    `EXAM: ${exam}`,
    "PAIRS:",
    ...pairs.map((pair, index) => `${index + 1}. ${pair.subject} — in ${pair.part}`),
    `DOCUMENTS: ${documents}`,
  ].join("\n");
}

/** A subject's questions and points in each part that tests it, as the documents state them. */
export async function findPartNumbers({
  analytics,
  documents,
  exam,
  model = defaultModel,
  pairs,
  reasoning = defaultReasoning,
  serviceTier,
  useFallback = true,
}: {
  analytics?: AiGenerationContext;
  documents: ResearchDocument[];
  exam: string;
  model?: string;
  pairs: readonly PartPair[];
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
}) {
  const intro = toIntro({ documents: documents.length, exam, pairs });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: taskPrompt,
        model,
        output: Output.object({ schema }),
        prompt: [
          { content: [{ text: intro, type: "text" }, ...toDocumentParts(documents)], role: "user" },
        ],
        providerOptions: buildProviderOptions({ fallbackModels, model, serviceTier, useFallback }),
        reasoning,
        timeout: { totalMs: TIMEOUT_MS },
      }),
    libraryInput: true,
    systemPrompt: taskPrompt,
    task: "find-part-numbers",
  });

  const data: PartNumbersFinding[] = result.output.pairs;
  return { data, provenance, systemPrompt: taskPrompt, usage: result.usage, userPrompt: intro };
}
