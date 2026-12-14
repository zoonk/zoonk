import { Output, generateText } from "ai";
import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { numericEntrySchema, optionSelectSchema } from "../items/item-schemas";
import taskPrompt from "./extract-question-formats.prompt.md";
import { partialCreditSchema } from "./partial-credit";
import { mergeRepeatedFormats } from "./repeated-formats";
import { type ResearchDocument, toDocumentParts } from "./research-documents";

/**
 * Low reasoning, since it reads after the blueprint reading and adds to the wait. On 11 cases, 3
 * runs each (12 Dec 2026), Gemini 3.8 Flash scored 9.92 at $18.05/1k (p95 31s) and Luna 9.22 at
 * $15.11/1k (p95 36s): Luna dropped one of two formats a table row names (CISSP) in 2 of 3 runs.
 */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["openai/gpt-6-luna"] as const;
const defaultReasoning: Reasoning = "low";

/** A short read, since it adds to the wait after the blueprint reading; a step past it retries. */
const FORMATS_TIMEOUT_MS = 120_000;

/**
 * Code works out each format's share from every format's count, so the check only ever reads a
 * number its passage states.
 */
const formatCountSchema = z.object({
  per: z.enum(["exam", "paper", "subject", "section"]),
  unit: z.enum(["questions", "percent"]),
  value: z.number(),
});

export type FormatCount = z.infer<typeof formatCountSchema>;

export const questionFormatSchema = z.object({
  /** Null when not stated, and for written, oral and practical formats. */
  count: formatCountSchema.nullable(),
  /** Copied word for word when the count isn't in `passage`; the count's check reads it. */
  countPassage: z.string().nullable(),
  description: z.string(),
  document: z.number().int(),
  entry: numericEntrySchema.nullable(),
  kind: z.enum([
    "multipleChoice",
    "trueFalse",
    "essay",
    "shortAnswer",
    "numeric",
    "oral",
    "practical",
    "other",
  ]),
  /**
   * Copied word for word when the marking isn't in `passage`; the partial credit's check reads it.
   */
  markingPassage: z.string().nullable(),
  options: z.number().int().nullable(),
  partialCredit: partialCreditSchema.nullable(),
  passage: z.string(),
  sections: z.array(z.string()),
  /** Null for one pick. */
  select: optionSelectSchema.nullable(),
});

export type QuestionFormat = z.infer<typeof questionFormatSchema>;

const unscopedFormatSchema = questionFormatSchema.omit({ sections: true });

/** Ties formats only to the exam's own parts, so code compares names that are equal by construction. */
function toSchema(parts: readonly string[]) {
  const [first, ...others] = parts;

  return first === undefined
    ? z.object({ formats: z.array(unscopedFormatSchema) })
    : z.object({
        formats: z.array(
          unscopedFormatSchema.extend({ sections: z.array(z.enum([first, ...others])) }),
        ),
      });
}

function formatParts(parts: readonly string[]): string {
  return parts.length > 0 ? `\nPARTS:\n${parts.map((part) => `- ${part}`).join("\n")}` : "";
}

export type ExtractQuestionFormatsParams = {
  documents: ResearchDocument[];
  exam: string;
  /** The exam's parts from its reading (`listExamParts`); none before it, when no format is tied to a part. */
  parts?: readonly string[];
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** The exam's only read of its formats, tied to the parts the blueprint reading found. */
export async function extractQuestionFormats({
  analytics,
  documents,
  exam,
  model = defaultModel,
  parts = [],
  reasoning = defaultReasoning,
  serviceTier,
  useFallback = true,
}: ExtractQuestionFormatsParams) {
  const intro = `EXAM: ${exam}${formatParts(parts)}\nDOCUMENTS: ${documents.length}`;
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });
  const schema = toSchema(parts);

  const systemPrompt = selectPromptVariants({
    template: taskPrompt,
    variants: { parts: parts.length > 0 },
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: [
          { content: [{ text: intro, type: "text" }, ...toDocumentParts(documents)], role: "user" },
        ],
        providerOptions,
        reasoning,
        timeout: { totalMs: FORMATS_TIMEOUT_MS },
      }),
    libraryInput: true,
    systemPrompt,
    task: "extract-question-formats",
  });

  return {
    data: mergeRepeatedFormats(
      result.output.formats.map((format): QuestionFormat => ({ sections: [], ...format })),
    ),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt: intro,
  };
}
